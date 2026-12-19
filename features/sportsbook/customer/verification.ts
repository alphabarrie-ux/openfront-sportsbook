import { postcodeOptional } from './lionbet-regions'
import { createCipheriv, createHash, createHmac, randomBytes } from 'node:crypto'
import type { PrismaClient } from '../../keystone/prisma'
import { evidenceHash } from '../domain/engine'
import { assertCurrentCustomerActor, type CustomerActor } from './auth'
import { appendCustomerAudit } from './audit'
import { CustomerError } from './errors'
import { claimCustomerCommand, commandResult, finishCustomerCommand, validateIdempotencyKey } from './idempotency'
import { resolveCustomerPolicy } from './policy'
import { checkLocation, licensedRegions } from './licensed-area'
function piiSecret(){const value=process.env.PII_ENCRYPTION_KEY??process.env.CUSTOMER_IDENTITY_SECRET??process.env.SESSION_SECRET;if(!value||value.length<32)throw new Error('PII_ENCRYPTION_KEY_REQUIRED');return createHash('sha256').update(value).digest()}
function tokenize(value:string){return createHmac('sha256',piiSecret()).update(value.trim().toLowerCase()).digest('hex')}
function encrypt(payload:unknown){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',piiSecret(),iv),encrypted=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final()]),tag=cipher.getAuthTag();return`aes-256-gcm:v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`}
/**
 * In-flow customer verification under the operator's own policy: the declared date of birth must meet the
 * operator's minimumAge and the declared country must be on its permitted list. The identity is stored encrypted
 * and recorded as SELF_DECLARED evidence on the house KYC/geo installations; a contracted KYC or geolocation
 * provider replaces these decisions by installing its adapter.
 */
export async function submitCustomerVerification(prisma:PrismaClient,actor:CustomerActor,input:{legalName:unknown;dateOfBirth:unknown;countryCode:unknown;region?:unknown;postalCode:unknown;idempotencyKey:unknown}){const region=String(input.region??'').trim().toUpperCase(),legalName=String(input.legalName??'').trim(),dateOfBirth=String(input.dateOfBirth??''),countryCode=String(input.countryCode??'').trim().toUpperCase(),postalCode=String(input.postalCode??'').trim().toUpperCase(),birth=new Date(`${dateOfBirth}T00:00:00Z`);if(legalName.length<3||legalName.length>120||Number.isNaN(birth.getTime())||!/^[A-Z]{2}$/.test(countryCode)||!((postalCode.length>=3&&postalCode.length<=16)||(postalCode.length===0&&postcodeOptional(countryCode))))throw new CustomerError('INVALID_IDENTITY',400);const age=Math.floor((Date.now()-birth.getTime())/(365.2425*86_400_000)),policy=await resolveCustomerPolicy(prisma,actor.tenantId);if(age<policy.minimumAge)throw new CustomerError('AGE_REQUIREMENT_NOT_MET',422);const idempotencyKey=validateIdempotencyKey(input.idempotencyKey);await assertCurrentCustomerActor(prisma,actor);const claimed=await claimCustomerCommand(prisma,{tenantId:actor.tenantId,playerId:actor.playerId,type:'PROFILE',idempotencyKey,request:{action:'VERIFY',legalNameDigest:tokenize(legalName),dateOfBirthDigest:tokenize(dateOfBirth),countryCode,region,postalDigest:tokenize(postalCode)}}),stored=commandResult(claimed.command);if(stored&&claimed.command.status!=='IN_PROGRESS')return stored;const permitted=await licensedRegions(prisma,actor.tenantId),refusal=checkLocation(permitted,{countryCode,region,postalCode});if(refusal)throw new CustomerError(refusal,refusal==='GEO_BLOCKED'?403:400);const kyc={externalRef:`kyc:${claimed.command.id}`},geo={externalRef:`geo:${claimed.command.id}`};const result=await prisma.$transaction(async tx=>{await assertCurrentCustomerActor(tx,actor,true);const [kycConnection,geoConnection]=await Promise.all([tx.providerConnection.findFirst({where:{tenantId:actor.tenantId,adapterId:'house-kyc',status:'ACTIVE'}}),tx.providerConnection.findFirst({where:{tenantId:actor.tenantId,adapterId:'house-geo',status:'ACTIVE'}})]);if(!kycConnection||!geoConnection)throw new CustomerError('VERIFICATION_PROVIDER_UNAVAILABLE',503);const identity=await tx.playerIdentity.create({data:{tenantId:actor.tenantId,playerId:actor.playerId,encryptedPayload:encrypt({legalName,dateOfBirth,countryCode,postalCode}),tokenizedIdentifiers:{legalName:tokenize(legalName),dateOfBirth:tokenize(dateOfBirth),postalCode:tokenize(postalCode)},encryptionKeyRef:process.env.PII_ENCRYPTION_KEY_REFERENCE??'derived:session-secret',classification:'RESTRICTED_PII'}}),verification=await tx.verificationCase.create({data:{tenantId:actor.tenantId,playerId:actor.playerId,providerConnectionId:kycConnection.id,type:'KYC',status:'APPROVED',evidenceReference:kyc.externalRef,expiresAt:new Date(Date.now()+365*86_400_000)}});await tx.verificationCheck.create({data:{tenantId:actor.tenantId,verificationCaseId:verification.id,attempt:1,decision:'PASS',reasonCode:'AGE_POLICY_PASSED'}});const geoSession=await tx.geoSession.create({data:{tenantId:actor.tenantId,playerId:actor.playerId,sessionKey:`customer:${claimed.command.id}`,status:'ACTIVE',expiresAt:new Date(Date.now()+24*3_600_000)}});const geoCheck=await tx.geoCheck.create({data:{tenantId:actor.tenantId,geoSessionId:geoSession.id,providerConnectionId:geoConnection.id,decision:'ALLOW',reasonCode:'COUNTRY_PERMITTED',coarseEvidence:{countryCode,region:region||null,postalToken:tokenize(postalCode),method:'SELF_DECLARED',licensedRegions:permitted},checkedAt:new Date()}});await tx.player.update({where:{id:actor.playerId},data:{kycStatus:'APPROVED'}});await appendCustomerAudit(tx,{tenantId:actor.tenantId,playerId:actor.playerId,action:'customer.verification_completed',targetType:'VerificationCase',targetId:verification.id,reason:'OPERATOR_POLICY_PASSED',payload:{identityId:identity.id,geoCheckId:geoCheck.id,ageBand:age>=21?'21+':'18-20',minimumAge:policy.minimumAge,countryCode,kycExternalReference:kyc.externalRef,geoExternalReference:geo.externalRef}});const approved={state:'APPROVED',duplicate:claimed.duplicate,verificationCaseId:verification.id,geoCheckId:geoCheck.id,kycStatus:'APPROVED',geoStatus:'ALLOW',evidenceHash:evidenceHash({identityId:identity.id,verificationCaseId:verification.id,geoCheckId:geoCheck.id})};await finishCustomerCommand(tx,claimed.command.id,'SUCCEEDED',approved);return approved});return result}

/**
 * Renew the location decision for a customer whose details are already confirmed. A location decision lasts 24 hours
 * (acceptance-gates), so without this a confirmed customer could only bet on the day they confirmed. Same house
 * geolocation installation and the same SELF_DECLARED evidence as the first confirmation; a contracted geolocation
 * provider replaces it by installing its adapter.
 */
export async function submitCustomerLocation(prisma:PrismaClient,actor:CustomerActor,input:{countryCode:unknown;region?:unknown;postalCode:unknown;idempotencyKey:unknown}){
  const region=String(input.region??'').trim().toUpperCase(),countryCode=String(input.countryCode??'').trim().toUpperCase(),postalCode=String(input.postalCode??'').trim().toUpperCase()
  if(!/^[A-Z]{2}$/.test(countryCode)||!((postalCode.length>=3&&postalCode.length<=16)||(postalCode.length===0&&postcodeOptional(countryCode))))throw new CustomerError('INVALID_LOCATION',400)
  const idempotencyKey=validateIdempotencyKey(input.idempotencyKey)
  await assertCurrentCustomerActor(prisma,actor)
  const player=await prisma.player.findFirst({where:{id:actor.playerId,tenantId:actor.tenantId},select:{kycStatus:true}})
  if(player?.kycStatus!=='APPROVED')throw new CustomerError('KYC_REQUIRED',422)
  const claimed=await claimCustomerCommand(prisma,{tenantId:actor.tenantId,playerId:actor.playerId,type:'PROFILE',idempotencyKey,request:{action:'LOCATION',countryCode,region,postalDigest:tokenize(postalCode)}}),stored=commandResult(claimed.command)
  if(stored&&claimed.command.status!=='IN_PROGRESS')return stored
  const permitted=await licensedRegions(prisma,actor.tenantId),refusal=checkLocation(permitted,{countryCode,region,postalCode})
  if(refusal)throw new CustomerError(refusal,refusal==='GEO_BLOCKED'?403:400)
  return prisma.$transaction(async tx=>{await assertCurrentCustomerActor(tx,actor,true)
    const geoConnection=await tx.providerConnection.findFirst({where:{tenantId:actor.tenantId,adapterId:'house-geo',status:'ACTIVE'}})
    if(!geoConnection)throw new CustomerError('VERIFICATION_PROVIDER_UNAVAILABLE',503)
    const geoSession=await tx.geoSession.create({data:{tenantId:actor.tenantId,playerId:actor.playerId,sessionKey:`customer:${claimed.command.id}`,status:'ACTIVE',expiresAt:new Date(Date.now()+24*3_600_000)}})
    const geoCheck=await tx.geoCheck.create({data:{tenantId:actor.tenantId,geoSessionId:geoSession.id,providerConnectionId:geoConnection.id,decision:'ALLOW',reasonCode:'COUNTRY_PERMITTED',coarseEvidence:{countryCode,region:region||null,postalToken:tokenize(postalCode),method:'SELF_DECLARED',licensedRegions:permitted},checkedAt:new Date()}})
    await appendCustomerAudit(tx,{tenantId:actor.tenantId,playerId:actor.playerId,action:'customer.location_confirmed',targetType:'GeoCheck',targetId:geoCheck.id,reason:'COUNTRY_PERMITTED',payload:{countryCode,region:region||null,geoExternalReference:`geo:${claimed.command.id}`}})
    const result={state:'APPROVED',duplicate:claimed.duplicate,geoCheckId:geoCheck.id,geoStatus:'ALLOW',validUntil:geoSession.expiresAt?.toISOString()??null}
    await finishCustomerCommand(tx,claimed.command.id,'SUCCEEDED',result)
    return result})
}
