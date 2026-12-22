"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// features/keystone/session-assurance.ts
function hasOperatorMfaAssurance(session, now = Date.now()) {
  const claim = session?.operatorMfaAssurance;
  if (!claim || !Number.isSafeInteger(claim.issuedAt) || !Number.isSafeInteger(claim.expiresAt)) return false;
  return claim.issuedAt <= now && claim.expiresAt > now && claim.expiresAt - claim.issuedAt <= OPERATOR_MFA_ASSURANCE_TTL_MS && typeof claim.nonce === "string" && claim.nonce.length >= 20;
}
async function startOperatorMfaSession(context, itemId, now = Date.now()) {
  if (!context.sessionStrategy?.start) throw new Error("SESSION_ISSUANCE_UNAVAILABLE");
  const token = await context.sessionStrategy.start({
    context,
    data: {
      // @keystone-6/auth only resolves sessions sealed for its list.
      listKey: "User",
      itemId,
      operatorMfaAssurance: {
        issuedAt: now,
        expiresAt: now + OPERATOR_MFA_ASSURANCE_TTL_MS,
        nonce: (0, import_node_crypto.randomUUID)()
      }
    }
  });
  if (typeof token !== "string" || token.length === 0) throw new Error("SESSION_ISSUANCE_FAILED");
  return token;
}
var import_node_crypto, OPERATOR_MFA_ASSURANCE_TTL_MS;
var init_session_assurance = __esm({
  "features/keystone/session-assurance.ts"() {
    "use strict";
    import_node_crypto = require("node:crypto");
    OPERATOR_MFA_ASSURANCE_TTL_MS = 12 * 60 * 60 * 1e3;
  }
});

// features/keystone/access.ts
function isSignedIn({ session }) {
  return Boolean(session);
}
async function currentUser({ session, context }) {
  if (!session?.itemId || !context?.prisma) return null;
  return context.prisma.user.findUnique({ where: { id: session.itemId }, include: { role: true } });
}
var isOperatorSessionAssured, currentOperatorPermission, currentCapability, OVERSIGHT_READABLE_CAPABILITIES, canReadWithOversight, currentReadCapability, currentTenantId, currentTenantScope, currentTenantItemScope, assuredPermission, permissions, rules;
var init_access = __esm({
  "features/keystone/access.ts"() {
    "use strict";
    init_session_assurance();
    isOperatorSessionAssured = (session) => hasOperatorMfaAssurance(session);
    currentOperatorPermission = (capability) => async (args) => {
      if (!isOperatorSessionAssured(args.session)) return false;
      const user = await currentUser(args);
      return Boolean(user?.role?.[capability]);
    };
    currentCapability = (capability) => async (args) => {
      if (!isOperatorSessionAssured(args.session)) return false;
      const user = await currentUser(args);
      return Boolean(user?.tenantId && user.role?.[capability]);
    };
    OVERSIGHT_READABLE_CAPABILITIES = ["canManageFinance", "canTrade", "canManageRisk", "canManageCompliance"];
    canReadWithOversight = (role, capability) => Boolean(role?.[capability] || role?.canReadOperations && OVERSIGHT_READABLE_CAPABILITIES.includes(capability));
    currentReadCapability = (capability) => async (args) => {
      if (!isOperatorSessionAssured(args.session)) return false;
      const user = await currentUser(args);
      return Boolean(user?.tenantId && canReadWithOversight(user.role, capability));
    };
    currentTenantId = async (args) => {
      const user = await currentUser(args);
      return user?.tenantId ?? null;
    };
    currentTenantScope = async (args) => {
      const tenantId = await currentTenantId(args);
      return tenantId ? { tenant: { id: { equals: tenantId } } } : false;
    };
    currentTenantItemScope = async (args) => {
      const tenantId = await currentTenantId(args);
      return tenantId ? { id: { equals: tenantId } } : false;
    };
    assuredPermission = (capability) => ({ session }) => isOperatorSessionAssured(session) && Boolean(session?.data.role?.[capability]);
    permissions = {
      canManagePeople: assuredPermission("canManagePeople"),
      canManageRoles: assuredPermission("canManageRoles"),
      canManageSportsbook: assuredPermission("canManageSportsbook"),
      canTrade: assuredPermission("canTrade"),
      canManageRisk: assuredPermission("canManageRisk"),
      canManageCompliance: assuredPermission("canManageCompliance"),
      canManageAml: assuredPermission("canManageAml"),
      canManageMarketing: assuredPermission("canManageMarketing"),
      canManageFinance: assuredPermission("canManageFinance"),
      canManageIntegrations: assuredPermission("canManageIntegrations"),
      canApproveSensitiveActions: assuredPermission("canApproveSensitiveActions"),
      canReadAudit: assuredPermission("canReadAudit")
    };
    rules = {
      sameTenant: ({ session }) => session?.data.tenant?.id ? { tenant: { id: { equals: session.data.tenant.id } } } : false,
      canReadPeople: async (args) => {
        const { session } = args;
        if (!session) return false;
        const user = await currentUser(args);
        if (isOperatorSessionAssured(session) && user?.tenantId && user.role?.canSeeOtherPeople) {
          return { OR: [{ id: { equals: session.itemId } }, { tenant: { id: { equals: user.tenantId } } }] };
        }
        return { id: { equals: session.itemId } };
      },
      canUpdatePeople: async (args) => {
        const { session } = args;
        if (!session) return false;
        const user = await currentUser(args);
        if (isOperatorSessionAssured(session) && user?.tenantId && user.role?.canEditOtherPeople) {
          return { OR: [{ id: { equals: session.itemId } }, { tenant: { id: { equals: user.tenantId } } }] };
        }
        return { id: { equals: session.itemId } };
      },
      canDeletePeople: async (args) => {
        const { session } = args;
        if (!session || !isOperatorSessionAssured(session)) return false;
        const user = await currentUser(args);
        if (!user?.tenantId || !user.role?.canManagePeople) return false;
        return { AND: [{ tenant: { id: { equals: user.tenantId } } }, { id: { not: { equals: session.itemId } } }] };
      }
    };
  }
});

// features/keystone/models/trackingFields.ts
var import_fields, trackingFields;
var init_trackingFields = __esm({
  "features/keystone/models/trackingFields.ts"() {
    "use strict";
    import_fields = require("@keystone-6/core/fields");
    trackingFields = {
      createdAt: (0, import_fields.timestamp)({ access: { read: () => true, create: () => false, update: () => false }, validation: { isRequired: true }, defaultValue: { kind: "now" }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "read" } } }),
      updatedAt: (0, import_fields.timestamp)({ access: { read: () => true, create: () => false, update: () => false }, validation: { isRequired: true }, defaultValue: { kind: "now" }, db: { updatedAt: true }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "read" } } })
    };
  }
});

// features/keystone/models/User.ts
var import_core, import_access, import_fields2, userOwnershipAccess, User;
var init_User = __esm({
  "features/keystone/models/User.ts"() {
    "use strict";
    import_core = require("@keystone-6/core");
    import_access = require("@keystone-6/core/access");
    import_fields2 = require("@keystone-6/core/fields");
    init_access();
    init_trackingFields();
    userOwnershipAccess = { create: import_access.denyAll, update: import_access.denyAll };
    User = (0, import_core.list)({
      access: {
        operation: {
          ...(0, import_access.allOperations)(isSignedIn),
          create: (args) => {
            if (process.env.PUBLIC_SIGNUPS_ALLOWED === "true") {
              return true;
            }
            return currentOperatorPermission("canManagePeople")(args);
          },
          delete: currentOperatorPermission("canManagePeople")
        },
        filter: {
          query: rules.canReadPeople,
          update: rules.canUpdatePeople,
          delete: rules.canDeletePeople
        }
      },
      ui: {
        hideCreate: (args) => !permissions.canManagePeople(args),
        hideDelete: (args) => !permissions.canManagePeople(args),
        listView: {
          initialColumns: ["name", "email", "role", "tenant"]
        },
        itemView: {
          defaultFieldMode: ({ session, item }) => session?.data.role?.canEditOtherPeople || session?.itemId === item?.id ? "edit" : "read"
        }
      },
      fields: {
        name: (0, import_fields2.text)({
          validation: {
            isRequired: true
          }
        }),
        email: (0, import_fields2.text)({
          isIndexed: "unique",
          validation: {
            isRequired: true
          }
        }),
        passwordResetToken: (0, import_fields2.text)({ defaultValue: null, db: { isNullable: true }, access: { read: import_access.denyAll, create: import_access.denyAll, update: import_access.denyAll }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "hidden" } } }),
        passwordResetIssuedAt: (0, import_fields2.timestamp)({ access: { read: import_access.denyAll, create: import_access.denyAll, update: import_access.denyAll }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "hidden" } } }),
        passwordResetRedeemedAt: (0, import_fields2.timestamp)({ access: { read: import_access.denyAll, create: import_access.denyAll, update: import_access.denyAll }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "hidden" } } }),
        operatorMfaEnabled: (0, import_fields2.checkbox)({ defaultValue: false, access: { create: import_access.denyAll, update: import_access.denyAll }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "read" } } }),
        operatorMfaSecret: (0, import_fields2.text)({ defaultValue: null, db: { isNullable: true }, access: { read: import_access.denyAll, create: import_access.denyAll, update: import_access.denyAll }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "hidden" } } }),
        operatorMfaRecoveryHashes: (0, import_fields2.json)({ access: { read: import_access.denyAll, create: import_access.denyAll, update: import_access.denyAll }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "hidden" } } }),
        operatorMfaFailedAttempts: (0, import_fields2.integer)({ defaultValue: 0, access: { read: import_access.denyAll, create: import_access.denyAll, update: import_access.denyAll }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "hidden" } } }),
        operatorMfaLockedUntil: (0, import_fields2.timestamp)({ access: { read: import_access.denyAll, create: import_access.denyAll, update: import_access.denyAll }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "hidden" } } }),
        operatorMfaEnrolledAt: (0, import_fields2.timestamp)({ access: { create: import_access.denyAll, update: import_access.denyAll }, ui: { createView: { fieldMode: "hidden" }, itemView: { fieldMode: "read" } } }),
        password: (0, import_fields2.password)({
          access: {
            read: import_access.denyAll,
            update: async ({ session, item, context }) => await currentOperatorPermission("canManagePeople")({ session, context }) || session?.itemId === item.id
          },
          validation: { isRequired: true }
        }),
        tenant: (0, import_fields2.relationship)({
          ref: "Tenant",
          label: "Operator",
          access: userOwnershipAccess
        }),
        ...trackingFields,
        onboardingStatus: (0, import_fields2.select)({
          options: [
            { label: "Not Started", value: "not_started" },
            { label: "In Progress", value: "in_progress" },
            { label: "Completed", value: "completed" },
            { label: "Dismissed", value: "dismissed" }
          ],
          defaultValue: "not_started",
          access: { update: import_access.denyAll }
        }),
        role: (0, import_fields2.relationship)({
          ref: "Role.assignedTo",
          access: userOwnershipAccess,
          ui: {
            itemView: {
              fieldMode: (args) => permissions.canManagePeople(args) ? "edit" : "read"
            }
          }
        })
      }
    });
  }
});

// features/keystone/models/Role.ts
var import_core2, import_access3, import_fields3, Role;
var init_Role = __esm({
  "features/keystone/models/Role.ts"() {
    "use strict";
    import_core2 = require("@keystone-6/core");
    import_access3 = require("@keystone-6/core/access");
    import_fields3 = require("@keystone-6/core/fields");
    init_access();
    init_trackingFields();
    Role = (0, import_core2.list)({
      access: {
        operation: { query: isSignedIn, create: import_access3.denyAll, update: import_access3.denyAll, delete: import_access3.denyAll },
        filter: { query: ({ session }) => session?.data.tenant?.id ? { OR: [{ tenant: { id: { equals: session.data.tenant.id } } }, { assignedTo: { some: { id: { equals: session.itemId } } } }] } : { assignedTo: { some: { id: { equals: session?.itemId ?? "" } } } } }
      },
      ui: {
        hideCreate: true,
        hideDelete: true,
        listView: {
          initialColumns: ["name", "assignedTo"]
        },
        itemView: { defaultFieldMode: "read" }
      },
      fields: {
        tenant: (0, import_fields3.relationship)({ ref: "Tenant", access: { create: import_access3.denyAll, update: import_access3.denyAll } }),
        name: (0, import_fields3.text)({ validation: { isRequired: true } }),
        canSeeOtherPeople: (0, import_fields3.checkbox)({ defaultValue: false }),
        canEditOtherPeople: (0, import_fields3.checkbox)({ defaultValue: false }),
        canManagePeople: (0, import_fields3.checkbox)({ defaultValue: false }),
        canManageRoles: (0, import_fields3.checkbox)({ defaultValue: false }),
        canAccessDashboard: (0, import_fields3.checkbox)({ defaultValue: false }),
        canManageOnboarding: (0, import_fields3.checkbox)({ defaultValue: false }),
        canManageSportsbook: (0, import_fields3.checkbox)({ defaultValue: false }),
        canTrade: (0, import_fields3.checkbox)({ defaultValue: false }),
        canManageRisk: (0, import_fields3.checkbox)({ defaultValue: false }),
        canManageCompliance: (0, import_fields3.checkbox)({ defaultValue: false }),
        // LionBet: AML (MLRO and deputies) and marketing are separate PML functions.
        canManageAml: (0, import_fields3.checkbox)({ defaultValue: false }),
        canManageMarketing: (0, import_fields3.checkbox)({ defaultValue: false }),
        // LionBet: read-only oversight of finance, trading, risk, compliance, customers and payments (never AML).
        canReadOperations: (0, import_fields3.checkbox)({ defaultValue: false }),
        canManageFinance: (0, import_fields3.checkbox)({ defaultValue: false }),
        canManageIntegrations: (0, import_fields3.checkbox)({ defaultValue: false }),
        canApproveSensitiveActions: (0, import_fields3.checkbox)({ defaultValue: false }),
        canReadAudit: (0, import_fields3.checkbox)({ defaultValue: false }),
        ...trackingFields,
        assignedTo: (0, import_fields3.relationship)({
          ref: "User.role",
          many: true,
          ui: {
            itemView: { fieldMode: "read" }
          }
        })
      }
    });
  }
});

// features/platform/store-settings/lib/store-logo.ts
function normalizeStoreLogoColor(value) {
  const numeric = Number.parseFloat(String(value ?? DEFAULT_STORE_LOGO_COLOR));
  if (!Number.isFinite(numeric)) return DEFAULT_STORE_LOGO_COLOR;
  return String((numeric % 360 + 360) % 360);
}
var DEFAULT_STORE_LOGO_ICON, DEFAULT_STORE_LOGO_COLOR;
var init_store_logo = __esm({
  "features/platform/store-settings/lib/store-logo.ts"() {
    "use strict";
    DEFAULT_STORE_LOGO_ICON = '<svg fill="none" height="100%" viewBox="0 0 36 48" width="100%" xmlns="http://www.w3.org/2000/svg"><g fill="#155eef"><path d="m0 7.5h28.8c2.5202 0 3.7804 0 4.743.49047.8467.43143 1.5351 1.11984 1.9665 1.96657.4905.96256.4905 2.22276.4905 4.74296v1.8h-28.8c-2.52024 0-3.78035 0-4.74296-.4905-.84673-.4314-1.535139-1.1198-1.966569-1.9665-.490471-.9626-.490471-2.2228-.490471-4.743z"/><path d="m0 28.5h28.8c2.5202 0 3.7804 0 4.743-.4905.8467-.4314 1.5351-1.1198 1.9665-1.9665.4905-.9626.4905-2.2228.4905-4.743v-1.8h-28.8c-2.52024 0-3.78035 0-4.74296.4905-.84673.4314-1.535139 1.1198-1.966569 1.9665-.490471.9626-.490471 2.2228-.490471 4.743z"/><path d="m14 31.5h14.8c2.5202 0 3.7804 0 4.743.4905.8467.4314 1.5351 1.1198 1.9665 1.9665.4905.9626.4905 2.2228.4905 4.743v1.8h-14.8c-2.5202 0-3.7804 0-4.743-.4905-.8467-.4314-1.5351-1.1198-1.9665-1.9665-.4905-.9626-.4905-2.2228-.4905-4.743z"/></g></svg>';
    DEFAULT_STORE_LOGO_COLOR = "0";
  }
});

// features/keystone/utils/storeLogo.ts
function sanitizeStoreLogoSvg(svg) {
  const source = svg.trim();
  if (!source.startsWith("<svg") || !source.endsWith("</svg>") || source.length > 1e5) {
    return "";
  }
  if (/<!|<\?|\b(?:javascript|data|vbscript):|\bon[a-z]+\s*=|\b(?:href|src|style)\s*=/i.test(source)) {
    return "";
  }
  let tagCount = 0;
  let match;
  TAG_PATTERN.lastIndex = 0;
  while (match = TAG_PATTERN.exec(source)) {
    tagCount += 1;
    const element = match[1].toLowerCase();
    if (!ALLOWED_ELEMENTS.has(element)) return "";
    if (match[0].startsWith("</")) continue;
    const attributes = match[2];
    let consumed = "";
    ATTRIBUTE_PATTERN.lastIndex = 0;
    let attributeMatch;
    while (attributeMatch = ATTRIBUTE_PATTERN.exec(attributes)) {
      consumed += attributeMatch[0];
      const attribute = attributeMatch[1].toLowerCase();
      const value = attributeMatch[2].slice(1, -1);
      if (!ALLOWED_ATTRIBUTES.has(attribute)) return "";
      if (attribute === "id" && !/^[A-Za-z_][\w:.-]*$/.test(value)) return "";
      if (/url\(/i.test(value) && !/^url\(#[A-Za-z_][\w:.-]*\)$/.test(value)) return "";
    }
    const remainder = attributes.replace(consumed, "").replace(/\//g, "").trim();
    if (remainder) return "";
  }
  TAG_PATTERN.lastIndex = 0;
  if (tagCount === 0 || source.replace(TAG_PATTERN, "").trim()) return "";
  return source;
}
var ALLOWED_ELEMENTS, ALLOWED_ATTRIBUTES, ATTRIBUTE_PATTERN, TAG_PATTERN;
var init_storeLogo = __esm({
  "features/keystone/utils/storeLogo.ts"() {
    "use strict";
    ALLOWED_ELEMENTS = /* @__PURE__ */ new Set([
      "svg",
      "g",
      "path",
      "defs",
      "lineargradient",
      "radialgradient",
      "stop",
      "clippath",
      "rect",
      "circle",
      "ellipse",
      "line",
      "polyline",
      "polygon",
      "title",
      "desc"
    ]);
    ALLOWED_ATTRIBUTES = /* @__PURE__ */ new Set([
      "xmlns",
      "fill",
      "fill-rule",
      "clip-rule",
      "height",
      "width",
      "viewbox",
      "d",
      "clip-path",
      "id",
      "x1",
      "x2",
      "y1",
      "y2",
      "gradientunits",
      "gradienttransform",
      "offset",
      "stop-color",
      "stop-opacity",
      "opacity",
      "cx",
      "cy",
      "r",
      "rx",
      "ry",
      "x",
      "y",
      "transform",
      "stroke",
      "stroke-width",
      "stroke-linecap",
      "stroke-linejoin",
      "points",
      "role",
      "aria-hidden",
      "aria-label",
      "preserveaspectratio"
    ]);
    ATTRIBUTE_PATTERN = /\s+([A-Za-z_:][\w:.-]*)\s*=\s*("[^"]*"|'[^']*')/g;
    TAG_PATTERN = /<\/?\s*([A-Za-z][\w:-]*)([^<>]*)>/g;
  }
});

// features/keystone/models/Sportsbook.ts
var Sportsbook_exports = {};
__export(Sportsbook_exports, {
  AcceptanceDecision: () => AcceptanceDecision,
  AuditEvent: () => AuditEvent,
  Brand: () => Brand,
  Competition: () => Competition,
  Event: () => Event,
  Hold: () => Hold,
  InboxMessage: () => InboxMessage,
  JournalEntry: () => JournalEntry,
  JournalTransaction: () => JournalTransaction,
  Jurisdiction: () => Jurisdiction,
  LedgerAccount: () => LedgerAccount,
  Market: () => Market,
  OperatorJurisdiction: () => OperatorJurisdiction,
  OperatorLicence: () => OperatorLicence,
  Player: () => Player,
  PlayerLimit: () => PlayerLimit,
  PriceSnapshot: () => PriceSnapshot,
  ProviderConnection: () => ProviderConnection,
  Quote: () => Quote,
  RawEnvelope: () => RawEnvelope,
  ResultVersion: () => ResultVersion,
  Selection: () => Selection,
  SelfExclusion: () => SelfExclusion,
  Settlement: () => Settlement,
  Sport: () => Sport,
  Tenant: () => Tenant,
  Wager: () => Wager,
  WagerLeg: () => WagerLeg
});
var import_core3, import_access5, import_fields4, list3, requiredText, status, tenant, scopedAccess, tenantAccess, Tenant, Brand, Jurisdiction, OperatorJurisdiction, OperatorLicence, Player, PlayerLimit, SelfExclusion, Sport, Competition, Event, Market, Selection, PriceSnapshot, Quote, Wager, WagerLeg, AcceptanceDecision, ResultVersion, Settlement, LedgerAccount, JournalTransaction, JournalEntry, Hold, ProviderConnection, RawEnvelope, InboxMessage, AuditEvent;
var init_Sportsbook = __esm({
  "features/keystone/models/Sportsbook.ts"() {
    "use strict";
    import_core3 = require("@keystone-6/core");
    import_access5 = require("@keystone-6/core/access");
    import_fields4 = require("@keystone-6/core/fields");
    init_access();
    init_trackingFields();
    init_store_logo();
    init_storeLogo();
    list3 = (config2) => (0, import_core3.list)({ ...config2, ui: { hideNavigation: true, hideCreate: true, hideDelete: true, ...config2.ui }, graphql: { ...config2.graphql, maxTake: 100 } });
    requiredText = () => (0, import_fields4.text)({ validation: { isRequired: true } });
    status = (values, defaultValue = values[0]) => (0, import_fields4.select)({ type: "enum", options: values.map((value) => ({ label: value, value })), defaultValue });
    tenant = () => (0, import_fields4.relationship)({ ref: "Tenant", many: false, access: { create: import_access5.denyAll, update: import_access5.denyAll } });
    scopedAccess = (capability) => ({ operation: { query: currentReadCapability(capability), create: import_access5.denyAll, update: import_access5.denyAll, delete: import_access5.denyAll }, filter: { query: currentTenantScope } });
    tenantAccess = scopedAccess("canManageSportsbook");
    Tenant = list3({ access: { operation: { query: isSignedIn, create: import_access5.denyAll, update: import_access5.denyAll, delete: import_access5.denyAll }, filter: { query: currentTenantItemScope } }, fields: { name: requiredText(), slug: (0, import_fields4.text)({ isIndexed: "unique" }), status: status(["ACTIVE", "SUSPENDED", "CLOSED"]), defaultTimezone: requiredText(), supportedLocales: (0, import_fields4.json)(), dataResidencyRegion: (0, import_fields4.text)(), ...trackingFields } });
    Brand = list3({ access: tenantAccess, fields: { tenant: tenant(), name: requiredText(), domain: requiredText(), defaultLocale: requiredText(), defaultTimezone: (0, import_fields4.text)(), supportedLocales: (0, import_fields4.json)(), designTokens: (0, import_fields4.json)(), termsReference: (0, import_fields4.text)(), logoIcon: (0, import_fields4.text)({ defaultValue: DEFAULT_STORE_LOGO_ICON, hooks: { resolveInput: ({ resolvedData, fieldKey }) => {
      const value = resolvedData[fieldKey];
      if (value === void 0 || value === null || value === "") return value;
      return typeof value === "string" ? sanitizeStoreLogoSvg(value) : "";
    }, validate: ({ inputData, resolvedData, fieldKey, addValidationError }) => {
      const submitted = inputData?.[fieldKey];
      if (typeof submitted === "string" && submitted.trim() && !resolvedData?.[fieldKey]) addValidationError("Logo must be a valid, safe SVG document");
    } } }), logoColor: (0, import_fields4.text)({ defaultValue: DEFAULT_STORE_LOGO_COLOR, hooks: { resolveInput: ({ resolvedData, fieldKey }) => {
      const value = resolvedData[fieldKey];
      return value === void 0 ? value : normalizeStoreLogoColor(value);
    } } }), status: status(["ACTIVE", "INACTIVE"]), ...trackingFields } });
    Jurisdiction = list3({ access: { operation: { query: currentCapability("canManageSportsbook"), create: import_access5.denyAll, update: import_access5.denyAll, delete: import_access5.denyAll } }, fields: { code: (0, import_fields4.text)({ isIndexed: "unique" }), authority: requiredText(), status: status(["PENDING", "ACTIVE", "INACTIVE"]), ...trackingFields } });
    OperatorJurisdiction = list3({ access: tenantAccess, fields: { tenant: tenant(), jurisdiction: (0, import_fields4.relationship)({ ref: "Jurisdiction" }), licenseReference: requiredText(), policyVersion: requiredText(), effectiveFrom: (0, import_fields4.timestamp)(), effectiveTo: (0, import_fields4.timestamp)(), status: status(["PENDING", "ACTIVE", "SUSPENDED"]), ...trackingFields } });
    OperatorLicence = list3({ access: scopedAccess("canManageCompliance"), fields: { tenant: tenant(), jurisdiction: (0, import_fields4.relationship)({ ref: "Jurisdiction" }), licenceNumber: requiredText(), regulator: requiredText(), expiresAt: (0, import_fields4.timestamp)({ validation: { isRequired: true } }), permittedRegions: (0, import_fields4.json)({ defaultValue: [] }), status: status(["ACTIVE", "SUSPENDED"]), ...trackingFields } });
    Player = list3({ access: scopedAccess("canManageCompliance"), fields: { tenant: tenant(), brand: (0, import_fields4.relationship)({ ref: "Brand" }), subject: requiredText(), status: status(["PENDING", "ACTIVE", "SUSPENDED", "CLOSED"]), kycStatus: status(["REQUIRED", "PENDING", "APPROVED", "REJECTED"]), locale: requiredText(), timezone: (0, import_fields4.text)(), preferredOddsFormat: status(["DECIMAL", "AMERICAN", "FRACTIONAL"]), marketingAllowed: (0, import_fields4.checkbox)({ defaultValue: false }), riskBand: status(["LOW", "MEDIUM", "HIGH"]), ...trackingFields } });
    PlayerLimit = list3({ access: scopedAccess("canManageCompliance"), fields: { tenant: tenant(), player: (0, import_fields4.relationship)({ ref: "Player" }), type: status(["DEPOSIT", "STAKE", "LOSS", "SESSION"]), period: status(["DAILY", "WEEKLY", "MONTHLY"]), amountMinor: requiredText(), currency: requiredText(), effectiveFrom: (0, import_fields4.timestamp)({ validation: { isRequired: true } }), effectiveTo: (0, import_fields4.timestamp)(), ...trackingFields } });
    SelfExclusion = list3({ access: scopedAccess("canManageCompliance"), fields: { tenant: tenant(), player: (0, import_fields4.relationship)({ ref: "Player" }), scope: requiredText(), startsAt: (0, import_fields4.timestamp)({ validation: { isRequired: true } }), endsAt: (0, import_fields4.timestamp)(), status: status(["ACTIVE", "EXPIRED", "REVOKED"]), source: requiredText(), ...trackingFields } });
    Sport = list3({ access: scopedAccess("canTrade"), fields: { tenant: tenant(), key: requiredText(), name: requiredText(), active: (0, import_fields4.checkbox)({ defaultValue: true }), ...trackingFields } });
    Competition = list3({ access: scopedAccess("canTrade"), fields: { tenant: tenant(), sport: (0, import_fields4.relationship)({ ref: "Sport" }), region: (0, import_fields4.relationship)({ ref: "Region" }), key: requiredText(), name: requiredText(), timezone: (0, import_fields4.text)(), status: status(["ACTIVE", "INACTIVE"]), ...trackingFields } });
    Event = list3({ access: scopedAccess("canTrade"), fields: { tenant: tenant(), competition: (0, import_fields4.relationship)({ ref: "Competition" }), season: (0, import_fields4.relationship)({ ref: "Season" }), stage: (0, import_fields4.relationship)({ ref: "CompetitionStage" }), venue: (0, import_fields4.relationship)({ ref: "Venue" }), externalKey: requiredText(), name: requiredText(), startAt: (0, import_fields4.timestamp)({ validation: { isRequired: true } }), status: status(["SCHEDULED", "LIVE", "ENDED", "CANCELLED", "SUSPENDED"]), livePhase: (0, import_fields4.text)(), clockSeconds: (0, import_fields4.integer)(), officialResultStatus: status(["NONE", "PROVISIONAL", "APPROVED", "DISPUTED"]), version: (0, import_fields4.integer)({ defaultValue: 1 }), hiddenAt: (0, import_fields4.timestamp)({ access: { create: import_access5.denyAll, update: import_access5.denyAll } }), hiddenReason: (0, import_fields4.text)({ access: { create: import_access5.denyAll, update: import_access5.denyAll } }), ...trackingFields } });
    Market = list3({ access: scopedAccess("canTrade"), fields: { tenant: tenant(), event: (0, import_fields4.relationship)({ ref: "Event" }), definition: (0, import_fields4.relationship)({ ref: "MarketDefinition" }), definitionKey: requiredText(), parameters: (0, import_fields4.json)(), tradingMode: status(["PREMATCH", "LIVE"]), line: (0, import_fields4.text)(), marginBasisPoints: (0, import_fields4.integer)(), cashOutEnabled: (0, import_fields4.checkbox)({ defaultValue: false }), status: status(["OPEN", "SUSPENDED", "CLOSED", "GRADED"]), version: (0, import_fields4.integer)({ defaultValue: 1 }), ...trackingFields } });
    Selection = list3({ access: scopedAccess("canTrade"), fields: { tenant: tenant(), market: (0, import_fields4.relationship)({ ref: "Market" }), key: requiredText(), label: requiredText(), status: status(["OPEN", "SUSPENDED", "CLOSED"]), ...trackingFields } });
    PriceSnapshot = list3({ access: scopedAccess("canTrade"), fields: { tenant: tenant(), selection: (0, import_fields4.relationship)({ ref: "Selection" }), providerConnection: (0, import_fields4.relationship)({ ref: "ProviderConnection" }), decimalOdds: requiredText(), line: (0, import_fields4.text)(), sequence: requiredText(), effectiveAt: (0, import_fields4.timestamp)({ validation: { isRequired: true } }), receivedAt: (0, import_fields4.timestamp)({ validation: { isRequired: true } }), rawEnvelope: (0, import_fields4.relationship)({ ref: "RawEnvelope" }), status: status(["OPEN", "SUSPENDED"]), ...trackingFields } });
    Quote = list3({ access: scopedAccess("canManageRisk"), fields: { tenant: tenant(), player: (0, import_fields4.relationship)({ ref: "Player" }), selection: (0, import_fields4.relationship)({ ref: "Selection" }), priceSnapshot: (0, import_fields4.relationship)({ ref: "PriceSnapshot" }), structure: status(["STRAIGHT", "PARLAY", "SYSTEM", "ROUND_ROBIN", "TEASER", "EACH_WAY"]), promotion: (0, import_fields4.relationship)({ ref: "Promotion" }), legCount: (0, import_fields4.integer)({ defaultValue: 1 }), partCount: (0, import_fields4.integer)({ defaultValue: 1 }), stakeMinor: requiredText(), potentialReturnMinor: (0, import_fields4.text)(), currency: requiredText(), decimalOdds: requiredText(), priceChangeConsent: status(["EXACT", "ACCEPT_BETTER", "ACCEPT_WITHIN_TOLERANCE"]), liveDelayMs: (0, import_fields4.integer)({ defaultValue: 0 }), expiresAt: (0, import_fields4.timestamp)({ validation: { isRequired: true } }), termsHash: requiredText(), policyVersion: requiredText(), ...trackingFields } });
    Wager = list3({ access: scopedAccess("canManageRisk"), fields: { tenant: tenant(), player: (0, import_fields4.relationship)({ ref: "Player" }), quote: (0, import_fields4.relationship)({ ref: "Quote" }), legalEntity: (0, import_fields4.relationship)({ ref: "LegalEntity" }), operatorJurisdiction: (0, import_fields4.relationship)({ ref: "OperatorJurisdiction" }), brand: (0, import_fields4.relationship)({ ref: "Brand" }), channel: (0, import_fields4.relationship)({ ref: "OperatorChannel" }), structure: status(["STRAIGHT", "PARLAY", "SYSTEM", "ROUND_ROBIN", "TEASER", "EACH_WAY"]), promotion: (0, import_fields4.relationship)({ ref: "Promotion" }), bonusAward: (0, import_fields4.relationship)({ ref: "BonusAward" }), version: (0, import_fields4.integer)({ defaultValue: 1 }), idempotencyKey: requiredText(), stakeMinor: requiredText(), potentialReturnMinor: requiredText(), maxPayoutMinor: (0, import_fields4.text)(), currency: requiredText(), termsHash: requiredText(), priceChangeConsent: status(["EXACT", "ACCEPT_BETTER", "ACCEPT_WITHIN_TOLERANCE"]), liveDelayMs: (0, import_fields4.integer)({ defaultValue: 0 }), requestedAt: (0, import_fields4.timestamp)(), status: status(["PENDING", "DELAYED", "ACCEPTED", "REJECTED", "OPEN", "PARTIALLY_CASHED_OUT", "CASHED_OUT", "GRADED", "SETTLED", "VOID"]), acceptedAt: (0, import_fields4.timestamp)(), ...trackingFields } });
    WagerLeg = list3({ access: scopedAccess("canManageRisk"), fields: { tenant: tenant(), wager: (0, import_fields4.relationship)({ ref: "Wager" }), wagerPart: (0, import_fields4.relationship)({ ref: "WagerPart" }), legIndex: (0, import_fields4.integer)(), eventKey: requiredText(), marketKey: requiredText(), selectionKey: requiredText(), snapshotId: requiredText(), decimalOdds: requiredText(), line: (0, import_fields4.text)(), ruleVersion: requiredText(), correlationGroupKey: (0, import_fields4.text)(), live: (0, import_fields4.checkbox)({ defaultValue: false }), ...trackingFields } });
    AcceptanceDecision = list3({ access: scopedAccess("canManageRisk"), fields: { tenant: tenant(), wager: (0, import_fields4.relationship)({ ref: "Wager" }), quote: (0, import_fields4.relationship)({ ref: "Quote" }), accepted: (0, import_fields4.checkbox)({ defaultValue: false }), rejectionCode: (0, import_fields4.text)(), gateResults: (0, import_fields4.json)(), inputHash: requiredText(), ...trackingFields } });
    ResultVersion = list3({ access: scopedAccess("canManageRisk"), fields: { tenant: tenant(), event: (0, import_fields4.relationship)({ ref: "Event" }), providerConnection: (0, import_fields4.relationship)({ ref: "ProviderConnection" }), version: (0, import_fields4.integer)({ validation: { isRequired: true } }), status: status(["PENDING", "APPROVED", "REJECTED", "SUPERSEDED"]), payload: (0, import_fields4.json)(), payloadHash: requiredText(), approvedAt: (0, import_fields4.timestamp)(), ...trackingFields } });
    Settlement = list3({ access: scopedAccess("canManageRisk"), fields: { tenant: tenant(), wager: (0, import_fields4.relationship)({ ref: "Wager" }), resultVersion: (0, import_fields4.relationship)({ ref: "ResultVersion" }), settlementRun: (0, import_fields4.relationship)({ ref: "SettlementRun" }), version: (0, import_fields4.integer)({ validation: { isRequired: true } }), outcome: status(["WIN", "LOSS", "PUSH", "VOID", "DEAD_HEAT", "PARTIAL"]), grossPayoutMinor: (0, import_fields4.text)(), taxMinor: (0, import_fields4.text)(), payoutMinor: requiredText(), inputHash: requiredText(), journalTransaction: (0, import_fields4.relationship)({ ref: "JournalTransaction" }), reversalOf: (0, import_fields4.relationship)({ ref: "Settlement" }), ...trackingFields } });
    LedgerAccount = list3({ access: scopedAccess("canManageFinance"), fields: { tenant: tenant(), player: (0, import_fields4.relationship)({ ref: "Player" }), key: requiredText(), accountClass: status(["ASSET", "LIABILITY", "REVENUE", "EXPENSE", "EQUITY"]), currency: requiredText(), status: status(["ACTIVE", "FROZEN", "CLOSED"]), ...trackingFields } });
    JournalTransaction = list3({ access: scopedAccess("canManageFinance"), fields: { tenant: tenant(), type: requiredText(), idempotencyKey: requiredText(), correlationId: requiredText(), status: status(["POSTED", "REVERSED"]), reversalOf: (0, import_fields4.relationship)({ ref: "JournalTransaction" }), effectiveAt: (0, import_fields4.timestamp)({ validation: { isRequired: true } }), ...trackingFields } });
    JournalEntry = list3({ access: scopedAccess("canManageFinance"), fields: { tenant: tenant(), transaction: (0, import_fields4.relationship)({ ref: "JournalTransaction" }), account: (0, import_fields4.relationship)({ ref: "LedgerAccount" }), side: status(["DEBIT", "CREDIT"]), amountMinor: requiredText(), currency: requiredText(), ...trackingFields } });
    Hold = list3({ access: scopedAccess("canManageFinance"), fields: { tenant: tenant(), account: (0, import_fields4.relationship)({ ref: "LedgerAccount" }), purposeType: requiredText(), purposeId: requiredText(), amountMinor: requiredText(), status: status(["ACTIVE", "CAPTURED", "RELEASED", "EXPIRED"]), expiresAt: (0, import_fields4.timestamp)(), version: (0, import_fields4.integer)({ defaultValue: 1 }), ...trackingFields } });
    ProviderConnection = list3({ access: scopedAccess("canManageIntegrations"), fields: { tenant: tenant(), legalEntity: (0, import_fields4.relationship)({ ref: "LegalEntity" }), jurisdiction: (0, import_fields4.relationship)({ ref: "Jurisdiction" }), adapterId: requiredText(), adapterVersion: requiredText(), configReference: requiredText(), secretReference: (0, import_fields4.text)(), dataResidencyRegion: (0, import_fields4.text)(), failoverPriority: (0, import_fields4.integer)({ defaultValue: 100 }), capabilities: (0, import_fields4.json)(), certificationStatus: status(["INTERNAL", "PENDING", "CERTIFIED", "SUSPENDED"]), status: status(["ACTIVE", "DEGRADED", "DISABLED"]), ...trackingFields } });
    RawEnvelope = list3({ access: scopedAccess("canManageIntegrations"), fields: { tenant: tenant(), providerConnection: (0, import_fields4.relationship)({ ref: "ProviderConnection" }), direction: status(["INBOUND", "OUTBOUND"]), externalId: requiredText(), schemaVersion: requiredText(), installationRevision: (0, import_fields4.text)(), payload: (0, import_fields4.json)(), payloadHash: requiredText(), receivedAt: (0, import_fields4.timestamp)({ validation: { isRequired: true } }), ...trackingFields } });
    InboxMessage = list3({ access: scopedAccess("canManageIntegrations"), fields: { tenant: tenant(), rawEnvelope: (0, import_fields4.relationship)({ ref: "RawEnvelope" }), messageKey: requiredText(), type: requiredText(), status: status(["PENDING", "PROCESSING", "COMPLETED", "DEAD"]), attempts: (0, import_fields4.integer)({ defaultValue: 0 }), availableAt: (0, import_fields4.timestamp)(), leaseUntil: (0, import_fields4.timestamp)(), leaseOwner: (0, import_fields4.text)(), lastError: (0, import_fields4.text)(), ...trackingFields } });
    AuditEvent = list3({ access: scopedAccess("canReadAudit"), fields: { tenant: tenant(), actorId: requiredText(), action: requiredText(), targetType: requiredText(), targetId: requiredText(), reason: (0, import_fields4.text)(), payloadHash: requiredText(), previousHash: (0, import_fields4.text)(), hash: requiredText(), ...trackingFields } });
  }
});

// features/keystone/models/SportsbookP0.ts
var SportsbookP0_exports = {};
__export(SportsbookP0_exports, {
  AMLCase: () => AMLCase,
  AccountRestriction: () => AccountRestriction,
  ApiRateBucket: () => ApiRateBucket,
  ApprovalRequest: () => ApprovalRequest,
  AuditAnchor: () => AuditAnchor,
  BalanceProjection: () => BalanceProjection,
  BetSlip: () => BetSlip,
  BetSlipItem: () => BetSlipItem,
  CashOutOffer: () => CashOutOffer,
  Competitor: () => Competitor,
  ComplianceReport: () => ComplianceReport,
  ConfigValue: () => ConfigValue,
  Consent: () => Consent,
  DataCorrectionCase: () => DataCorrectionCase,
  Dispute: () => Dispute,
  DisputeEvent: () => DisputeEvent,
  EventParticipant: () => EventParticipant,
  ExposurePosition: () => ExposurePosition,
  GeoCheck: () => GeoCheck,
  GeoSession: () => GeoSession,
  Incident: () => Incident,
  LegGrade: () => LegGrade,
  LegalHold: () => LegalHold,
  LimitProfile: () => LimitProfile,
  LimitRule: () => LimitRule,
  MarketGrade: () => MarketGrade,
  OnboardingProgress: () => OnboardingProgress,
  PaymentAttempt: () => PaymentAttempt,
  PaymentIntent: () => PaymentIntent,
  PlayerIdentity: () => PlayerIdentity,
  ProviderEntityMapping: () => ProviderEntityMapping,
  ReconciliationItem: () => ReconciliationItem,
  ReconciliationRun: () => ReconciliationRun,
  ResettlementCase: () => ResettlementCase,
  RoleGrant: () => RoleGrant,
  TaxAssessment: () => TaxAssessment,
  Team: () => Team,
  TradingStatusChange: () => TradingStatusChange,
  VerificationCase: () => VerificationCase,
  VerificationCheck: () => VerificationCheck,
  WagerStatusEvent: () => WagerStatusEvent,
  WebhookReplay: () => WebhookReplay
});
var import_core4, import_access7, import_fields5, list4, t, rel, tenant2, st, scopedAccess2, immutable, f, Team, RoleGrant, ApprovalRequest, ConfigValue, PlayerIdentity, VerificationCase, VerificationCheck, AMLCase, GeoSession, GeoCheck, AccountRestriction, Consent, Competitor, EventParticipant, ProviderEntityMapping, TradingStatusChange, LimitProfile, LimitRule, ExposurePosition, BetSlip, BetSlipItem, WagerStatusEvent, MarketGrade, LegGrade, ResettlementCase, CashOutOffer, Dispute, DisputeEvent, BalanceProjection, PaymentIntent, PaymentAttempt, ReconciliationRun, ReconciliationItem, TaxAssessment, Incident, ComplianceReport, LegalHold, DataCorrectionCase, ApiRateBucket, WebhookReplay, AuditAnchor, OnboardingProgress;
var init_SportsbookP0 = __esm({
  "features/keystone/models/SportsbookP0.ts"() {
    "use strict";
    import_core4 = require("@keystone-6/core");
    import_access7 = require("@keystone-6/core/access");
    import_fields5 = require("@keystone-6/core/fields");
    init_access();
    init_trackingFields();
    list4 = (config2) => (0, import_core4.list)({ ...config2, ui: { hideNavigation: true, hideCreate: true, hideDelete: true, ...config2.ui }, graphql: { ...config2.graphql, maxTake: 100 } });
    t = () => (0, import_fields5.text)({ validation: { isRequired: true } });
    rel = (ref2) => (0, import_fields5.relationship)({ ref: ref2 });
    tenant2 = () => (0, import_fields5.relationship)({ ref: "Tenant", access: { create: import_access7.denyAll, update: import_access7.denyAll } });
    st = (v) => (0, import_fields5.select)({ type: "enum", options: v.map((value) => ({ label: value, value })), defaultValue: v[0] });
    scopedAccess2 = (capability) => ({ operation: { query: currentReadCapability(capability), create: import_access7.denyAll, update: import_access7.denyAll, delete: import_access7.denyAll }, filter: { query: currentTenantScope } });
    immutable = scopedAccess2("canManageSportsbook");
    f = (fields, access = immutable) => list4({ access, fields: { tenant: tenant2(), ...fields, ...trackingFields } });
    Team = f({ name: t(), status: st(["ACTIVE", "INACTIVE"]), members: (0, import_fields5.relationship)({ ref: "User", many: true }) }, scopedAccess2("canManageRoles"));
    RoleGrant = f({ user: rel("User"), role: rel("Role"), team: rel("Team"), scope: (0, import_fields5.json)(), effectiveFrom: (0, import_fields5.timestamp)(), effectiveTo: (0, import_fields5.timestamp)(), status: st(["ACTIVE", "REVOKED"]) }, scopedAccess2("canManageRoles"));
    ApprovalRequest = f({ action: t(), payloadHash: t(), requesterId: t(), approverId: (0, import_fields5.text)(), status: st(["PENDING", "APPROVED", "REJECTED", "EXPIRED"]), reason: (0, import_fields5.text)(), decidedAt: (0, import_fields5.timestamp)(), requestPayload: (0, import_fields5.json)(), expiresAt: (0, import_fields5.timestamp)(), consumedAt: (0, import_fields5.timestamp)(), consumedById: (0, import_fields5.text)(), consumedKey: (0, import_fields5.text)() }, scopedAccess2("canManageRoles"));
    ConfigValue = f({ key: t(), value: (0, import_fields5.json)(), valueType: t(), scopeType: t(), scopeId: (0, import_fields5.text)(), policyVersion: t(), effectiveFrom: (0, import_fields5.timestamp)(), effectiveTo: (0, import_fields5.timestamp)() }, scopedAccess2("canManageSportsbook"));
    PlayerIdentity = f({ player: rel("Player"), encryptedPayload: t(), tokenizedIdentifiers: (0, import_fields5.json)(), encryptionKeyRef: t(), classification: st(["RESTRICTED_PII"]) }, scopedAccess2("canManageCompliance"));
    VerificationCase = f({ player: rel("Player"), providerConnection: rel("ProviderConnection"), type: st(["KYC", "AGE", "ADDRESS"]), status: st(["PENDING", "APPROVED", "REJECTED", "EXPIRED"]), evidenceReference: (0, import_fields5.text)(), expiresAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageCompliance"));
    VerificationCheck = f({ verificationCase: rel("VerificationCase"), attempt: (0, import_fields5.integer)(), decision: st(["PENDING", "PASS", "FAIL", "REVIEW"]), reasonCode: (0, import_fields5.text)(), rawEnvelope: rel("RawEnvelope") }, scopedAccess2("canManageCompliance"));
    AMLCase = list4({ access: scopedAccess2("canManageAml"), ui: { label: "AML cases", singular: "AML case", plural: "AML cases" }, fields: { tenant: tenant2(), player: rel("Player"), status: st(["OPEN", "REVIEW", "CLOSED"]), riskBand: st(["LOW", "MEDIUM", "HIGH"]), restrictedEvidence: (0, import_fields5.json)(), ownerId: (0, import_fields5.text)(), ...trackingFields } });
    GeoSession = f({ player: rel("Player"), sessionKey: t(), status: st(["ACTIVE", "EXPIRED", "REVOKED"]), expiresAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageCompliance"));
    GeoCheck = f({ geoSession: rel("GeoSession"), providerConnection: rel("ProviderConnection"), decision: st(["ALLOW", "DENY", "UNKNOWN"]), reasonCode: (0, import_fields5.text)(), coarseEvidence: (0, import_fields5.json)(), checkedAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageCompliance"));
    AccountRestriction = f({ player: rel("Player"), capability: t(), reasonCode: t(), startsAt: (0, import_fields5.timestamp)(), endsAt: (0, import_fields5.timestamp)(), status: st(["ACTIVE", "EXPIRED", "REVOKED"]) }, scopedAccess2("canManageCompliance"));
    Consent = f({ player: rel("Player"), type: t(), policyVersion: t(), givenAt: (0, import_fields5.timestamp)(), withdrawnAt: (0, import_fields5.timestamp)(), evidenceHash: t() }, scopedAccess2("canManageCompliance"));
    Competitor = f({ key: t(), name: t(), status: st(["ACTIVE", "INACTIVE"]) }, scopedAccess2("canTrade"));
    EventParticipant = f({ event: rel("Event"), competitor: rel("Competitor"), role: t(), sortOrder: (0, import_fields5.integer)() }, scopedAccess2("canTrade"));
    ProviderEntityMapping = f({ providerConnection: rel("ProviderConnection"), entityType: t(), externalId: t(), canonicalType: t(), canonicalId: t(), confidence: (0, import_fields5.text)(), status: st(["PENDING", "APPROVED", "REJECTED"]) }, scopedAccess2("canTrade"));
    TradingStatusChange = f({ scopeType: t(), scopeId: t(), fromStatus: t(), toStatus: t(), reason: t(), source: t(), actorId: (0, import_fields5.text)(), effectiveAt: (0, import_fields5.timestamp)() }, scopedAccess2("canTrade"));
    LimitProfile = f({ name: t(), version: (0, import_fields5.integer)(), status: st(["DRAFT", "ACTIVE", "RETIRED"]), effectiveFrom: (0, import_fields5.timestamp)(), effectiveTo: (0, import_fields5.timestamp)() }, scopedAccess2("canManageRisk"));
    LimitRule = f({ profile: rel("LimitProfile"), scopeType: t(), scopeId: (0, import_fields5.text)(), maxStakeMinor: (0, import_fields5.text)(), maxPayoutMinor: (0, import_fields5.text)(), maxLiabilityMinor: (0, import_fields5.text)(), currency: t(), priority: (0, import_fields5.integer)() }, scopedAccess2("canManageRisk"));
    ExposurePosition = f({ scopeType: t(), scopeId: t(), currency: t(), stakeMinor: t(), liabilityMinor: t(), version: (0, import_fields5.integer)(), asOf: (0, import_fields5.timestamp)() }, scopedAccess2("canManageRisk"));
    BetSlip = f({ player: rel("Player"), currency: t(), status: st(["OPEN", "QUOTED", "EXPIRED", "ACCEPTED"]), expiresAt: (0, import_fields5.timestamp)(), version: (0, import_fields5.integer)(), quoteKey: (0, import_fields5.text)() }, scopedAccess2("canManageRisk"));
    BetSlipItem = f({ betSlip: rel("BetSlip"), selection: rel("Selection"), priceSnapshot: rel("PriceSnapshot"), requestedOdds: t(), line: (0, import_fields5.text)() }, scopedAccess2("canManageRisk"));
    WagerStatusEvent = f({ wager: rel("Wager"), fromStatus: (0, import_fields5.text)(), toStatus: t(), reasonCode: t(), actorId: (0, import_fields5.text)(), effectiveAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageRisk"));
    MarketGrade = f({ market: rel("Market"), resultVersion: rel("ResultVersion"), ruleVersion: t(), outcome: t(), factorNumerator: (0, import_fields5.text)(), factorDenominator: (0, import_fields5.text)(), trace: (0, import_fields5.json)(), inputHash: t() }, scopedAccess2("canManageRisk"));
    LegGrade = f({ wagerLeg: rel("WagerLeg"), marketGrade: rel("MarketGrade"), outcome: t(), factorNumerator: (0, import_fields5.text)(), factorDenominator: (0, import_fields5.text)(), inputHash: t() }, scopedAccess2("canManageRisk"));
    ResettlementCase = f({ wager: rel("Wager"), oldSettlement: rel("Settlement"), newResultVersion: rel("ResultVersion"), reason: t(), approvalRequest: rel("ApprovalRequest"), status: st(["PENDING", "APPROVED", "COMPLETED", "REJECTED"]) }, scopedAccess2("canManageRisk"));
    CashOutOffer = f({ wager: rel("Wager"), amountMinor: t(), currency: t(), portionNumerator: t(), portionDenominator: t(), feeMinor: (0, import_fields5.text)(), marginBasisPoints: (0, import_fields5.integer)(), valuationInputs: (0, import_fields5.json)(), valuationHash: t(), wagerVersion: (0, import_fields5.integer)(), offeredAt: (0, import_fields5.timestamp)(), expiresAt: (0, import_fields5.timestamp)(), status: st(["OPEN", "ACCEPTED", "EXPIRED", "WITHDRAWN"]) }, scopedAccess2("canManageRisk"));
    Dispute = f({ player: rel("Player"), wager: rel("Wager"), category: t(), status: st(["OPEN", "TRIAGED", "INVESTIGATING", "PROPOSED_RESOLUTION", "RESOLVED", "REJECTED", "APPEALED"]), evidence: (0, import_fields5.json)(), resolution: (0, import_fields5.text)(), approvalRequest: rel("ApprovalRequest"), resolvedAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageRisk"));
    DisputeEvent = f({ dispute: rel("Dispute"), type: t(), actorId: t(), evidenceHash: t(), details: (0, import_fields5.json)() }, scopedAccess2("canManageRisk"));
    BalanceProjection = f({ account: rel("LedgerAccount"), postedMinor: t(), pendingMinor: t(), availableMinor: t(), version: (0, import_fields5.integer)(), asOf: (0, import_fields5.timestamp)() }, scopedAccess2("canManageFinance"));
    PaymentIntent = f({ player: rel("Player"), type: st(["DEPOSIT", "WITHDRAWAL", "REFUND", "CHARGEBACK", "ADJUSTMENT"]), amountMinor: t(), feeMinor: (0, import_fields5.text)(), currency: t(), idempotencyKey: t(), status: st(["PENDING", "REVIEW", "PROCESSING", "SUCCEEDED", "FAILED", "UNKNOWN", "CANCELLED"]), providerConnection: rel("ProviderConnection"), paymentMethodReference: (0, import_fields5.text)(), providerSessionReference: (0, import_fields5.text)(), hold: rel("Hold"), riskEvidence: (0, import_fields5.json)(), completedAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageFinance"));
    PaymentAttempt = f({ paymentIntent: rel("PaymentIntent"), attempt: (0, import_fields5.integer)(), externalReference: (0, import_fields5.text)(), status: st(["PENDING", "SUCCEEDED", "FAILED", "UNKNOWN"]), rawEnvelope: rel("RawEnvelope"), reasonCode: (0, import_fields5.text)() }, scopedAccess2("canManageFinance"));
    ReconciliationRun = f({ type: t(), windowFrom: (0, import_fields5.timestamp)(), windowTo: (0, import_fields5.timestamp)(), status: st(["PENDING", "RUNNING", "COMPLETED", "FAILED"]), inputHash: t(), differenceMinor: (0, import_fields5.text)() }, scopedAccess2("canManageFinance"));
    ReconciliationItem = f({ run: rel("ReconciliationRun"), internalReference: t(), providerReference: (0, import_fields5.text)(), differenceMinor: t(), currency: t(), status: st(["MATCHED", "OPEN", "RESOLVED"]), resolutionJournal: rel("JournalTransaction") }, scopedAccess2("canManageFinance"));
    TaxAssessment = f({ wager: rel("Wager"), ruleVersion: t(), basisMinor: t(), amountMinor: t(), currency: t(), status: st(["CALCULATED", "POSTED", "REVERSED"]) }, scopedAccess2("canManageFinance"));
    Incident = f({ severity: st(["SEV1", "SEV2", "SEV3", "SEV4"]), title: t(), status: st(["OPEN", "MITIGATING", "RESOLVED"]), commanderId: (0, import_fields5.text)(), evidence: (0, import_fields5.json)(), resolvedAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageIntegrations"));
    ComplianceReport = f({ type: t(), periodStart: (0, import_fields5.timestamp)(), periodEnd: (0, import_fields5.timestamp)(), version: (0, import_fields5.integer)(), artifactHash: t(), artifactReference: t(), status: st(["DRAFT", "APPROVED", "SUBMITTED"]), submittedAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageCompliance"));
    LegalHold = f({ scopeType: t(), scopeId: t(), reason: t(), startsAt: (0, import_fields5.timestamp)(), endsAt: (0, import_fields5.timestamp)(), status: st(["ACTIVE", "RELEASED"]), approvalRequest: rel("ApprovalRequest") }, scopedAccess2("canManageCompliance"));
    DataCorrectionCase = f({ scopeType: t(), scopeId: t(), reason: t(), dryRunHash: t(), approvalRequest: rel("ApprovalRequest"), status: st(["PENDING", "APPROVED", "APPLIED", "REJECTED"]) }, scopedAccess2("canManageRisk"));
    ApiRateBucket = f({ keyHash: t(), scope: t(), windowStartedAt: (0, import_fields5.timestamp)(), count: (0, import_fields5.integer)({ defaultValue: 0 }), expiresAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageIntegrations"));
    WebhookReplay = f({ providerConnection: rel("ProviderConnection"), messageHash: t(), occurredAt: (0, import_fields5.timestamp)(), expiresAt: (0, import_fields5.timestamp)() }, scopedAccess2("canManageIntegrations"));
    AuditAnchor = f({ chainHeadHash: t(), eventCount: (0, import_fields5.integer)(), anchoredAt: (0, import_fields5.timestamp)(), externalReference: t(), status: st(["PENDING", "ANCHORED", "FAILED"]) }, scopedAccess2("canReadAudit"));
    OnboardingProgress = f({ stage: t(), status: st(["PENDING", "COMPLETE", "BLOCKED"]), evidenceHash: t(), completedAt: (0, import_fields5.timestamp)(), details: (0, import_fields5.json)() }, scopedAccess2("canManageSportsbook"));
  }
});

// features/keystone/models/Customer.ts
var Customer_exports = {};
__export(Customer_exports, {
  CustomerCommand: () => CustomerCommand,
  CustomerQuoteLegTerms: () => CustomerQuoteLegTerms,
  CustomerQuoteTerms: () => CustomerQuoteTerms,
  CustomerSession: () => CustomerSession
});
var import_core5, import_access9, import_fields6, list5, internalAccess, requiredText2, internalList, CustomerSession, CustomerCommand, CustomerQuoteTerms, CustomerQuoteLegTerms;
var init_Customer = __esm({
  "features/keystone/models/Customer.ts"() {
    "use strict";
    import_core5 = require("@keystone-6/core");
    import_access9 = require("@keystone-6/core/access");
    import_fields6 = require("@keystone-6/core/fields");
    init_trackingFields();
    list5 = (config2) => (0, import_core5.list)({ ...config2, ui: { hideNavigation: true, hideCreate: true, hideDelete: true, ...config2.ui }, graphql: { ...config2.graphql, maxTake: 100 } });
    internalAccess = {
      operation: {
        query: import_access9.denyAll,
        create: import_access9.denyAll,
        update: import_access9.denyAll,
        delete: import_access9.denyAll
      }
    };
    requiredText2 = (isIndexed) => (0, import_fields6.text)({
      validation: { isRequired: true },
      ...isIndexed ? { isIndexed } : {}
    });
    internalList = (fields, graphql6 = {}) => list5({
      access: internalAccess,
      graphql: { omit: true, ...graphql6 },
      ui: { hideNavigation: true, hideCreate: true, hideDelete: true },
      fields: {
        ...fields,
        ...trackingFields
      }
    });
    CustomerSession = internalList({
      tenant: (0, import_fields6.relationship)({ ref: "Tenant" }),
      player: (0, import_fields6.relationship)({ ref: "Player" }),
      tokenDigest: requiredText2("unique"),
      expiresAt: (0, import_fields6.timestamp)({ validation: { isRequired: true } }),
      assuranceLevel: (0, import_fields6.select)({ type: "enum", options: ["GUEST", "PASSWORD", "MFA"].map((value) => ({ label: value, value })), defaultValue: "GUEST" }),
      deviceDigest: (0, import_fields6.text)(),
      lastSeenAt: (0, import_fields6.timestamp)(),
      revokedAt: (0, import_fields6.timestamp)()
    });
    CustomerCommand = internalList({
      tenant: (0, import_fields6.relationship)({ ref: "Tenant" }),
      player: (0, import_fields6.relationship)({ ref: "Player" }),
      commandKey: requiredText2("unique"),
      idempotencyKey: requiredText2(),
      type: (0, import_fields6.select)({
        type: "enum",
        options: ["WAGER", "FUND", "LIMIT", "EXCLUSION", "AUTH", "CASH_OUT", "PROMOTION", "DISPUTE", "PROFILE", "PRIVACY"].map((value) => ({ label: value, value })),
        defaultValue: "WAGER"
      }),
      requestHash: requiredText2(),
      status: (0, import_fields6.select)({
        type: "enum",
        options: ["IN_PROGRESS", "SUCCEEDED", "REJECTED"].map((value) => ({ label: value, value })),
        defaultValue: "IN_PROGRESS"
      }),
      result: (0, import_fields6.json)()
    });
    CustomerQuoteTerms = internalList({
      tenant: (0, import_fields6.relationship)({ ref: "Tenant" }),
      player: (0, import_fields6.relationship)({ ref: "Player" }),
      quote: (0, import_fields6.relationship)({ ref: "Quote" }),
      quoteKey: requiredText2("unique"),
      structure: (0, import_fields6.select)({ type: "enum", options: ["STRAIGHT", "PARLAY", "SYSTEM", "ROUND_ROBIN", "TEASER", "EACH_WAY"].map((value) => ({ label: value, value })), defaultValue: "STRAIGHT" }),
      legCount: (0, import_fields6.text)({ validation: { isRequired: true }, defaultValue: "1" }),
      partCount: (0, import_fields6.text)({ validation: { isRequired: true }, defaultValue: "1" }),
      partPlan: (0, import_fields6.json)(),
      priceChangeConsent: (0, import_fields6.text)({ defaultValue: "EXACT" }),
      liveDelayMs: (0, import_fields6.text)({ defaultValue: "0" }),
      bonusEconomics: (0, import_fields6.json)(),
      eventId: requiredText2(),
      marketId: requiredText2(),
      selectionId: requiredText2(),
      priceSnapshotId: requiredText2(),
      eventName: requiredText2(),
      marketName: requiredText2(),
      selectionName: requiredText2(),
      decimalOdds: requiredText2(),
      stakeMinor: requiredText2(),
      potentialReturnMinor: requiredText2(),
      currency: requiredText2(),
      termsHash: requiredText2(),
      expiresAt: (0, import_fields6.timestamp)({ validation: { isRequired: true } })
    }, { plural: "CustomerQuoteTermRecords" });
    CustomerQuoteLegTerms = internalList({
      tenant: (0, import_fields6.relationship)({ ref: "Tenant" }),
      player: (0, import_fields6.relationship)({ ref: "Player" }),
      quote: (0, import_fields6.relationship)({ ref: "Quote" }),
      quoteKey: requiredText2(),
      legIndex: (0, import_fields6.text)({ validation: { isRequired: true } }),
      eventId: requiredText2(),
      marketId: requiredText2(),
      selectionId: requiredText2(),
      priceSnapshotId: requiredText2(),
      eventName: requiredText2(),
      marketName: requiredText2(),
      selectionName: requiredText2(),
      decimalOdds: requiredText2(),
      line: (0, import_fields6.text)(),
      live: (0, import_fields6.select)({ type: "enum", options: ["PREMATCH", "LIVE"].map((value) => ({ label: value, value })), defaultValue: "PREMATCH" }),
      correlationGroupKey: (0, import_fields6.text)(),
      ruleVersion: requiredText2(),
      evidenceHash: requiredText2()
    }, { plural: "CustomerQuoteLegTermRecords" });
  }
});

// features/keystone/models/SportsbookFull.ts
var SportsbookFull_exports = {};
__export(SportsbookFull_exports, {
  AccessReview: () => AccessReview,
  AccountClosure: () => AccountClosure,
  AdapterCertificationRun: () => AdapterCertificationRun,
  AffiliateAttribution: () => AffiliateAttribution,
  AffordabilityAssessment: () => AffordabilityAssessment,
  BonusAward: () => BonusAward,
  BonusTransaction: () => BonusTransaction,
  BrandLocale: () => BrandLocale,
  CampaignBudget: () => CampaignBudget,
  CashOutAcceptance: () => CashOutAcceptance,
  CompetitionStage: () => CompetitionStage,
  ConfigDefinition: () => ConfigDefinition,
  CorrelationGroup: () => CorrelationGroup,
  CorrelationRule: () => CorrelationRule,
  CurrencyDefinition: () => CurrencyDefinition,
  CustomerCredential: () => CustomerCredential,
  CustomerDevice: () => CustomerDevice,
  CustomerFavorite: () => CustomerFavorite,
  CustomerPrivacyRequest: () => CustomerPrivacyRequest,
  CustomerRecoveryToken: () => CustomerRecoveryToken,
  DataExport: () => DataExport,
  EventScheduleChange: () => EventScheduleChange,
  FeatureFlag: () => FeatureFlag,
  FeedHealthSnapshot: () => FeedHealthSnapshot,
  HouseRuleVersion: () => HouseRuleVersion,
  IntegrationDeliveryAttempt: () => IntegrationDeliveryAttempt,
  IntegrityCase: () => IntegrityCase,
  JurisdictionPolicyVersion: () => JurisdictionPolicyVersion,
  LedgerAdjustmentRequest: () => LedgerAdjustmentRequest,
  LegalEntity: () => LegalEntity,
  MarketDefinition: () => MarketDefinition,
  Notification: () => Notification,
  OperatorChannel: () => OperatorChannel,
  PamSubjectMapping: () => PamSubjectMapping,
  PlayerStatement: () => PlayerStatement,
  Promotion: () => Promotion,
  PromotionRedemption: () => PromotionRedemption,
  PromotionRuleVersion: () => PromotionRuleVersion,
  ProviderHealthSample: () => ProviderHealthSample,
  Region: () => Region,
  ReportArtifact: () => ReportArtifact,
  RetentionExecution: () => RetentionExecution,
  RetentionPolicyVersion: () => RetentionPolicyVersion,
  SafeguardingAccount: () => SafeguardingAccount,
  SafeguardingReconciliation: () => SafeguardingReconciliation,
  ScreeningHit: () => ScreeningHit,
  Season: () => Season,
  SettlementLine: () => SettlementLine,
  SettlementRun: () => SettlementRun,
  SupportCase: () => SupportCase,
  SupportCaseEvent: () => SupportCaseEvent,
  TaxRuleVersion: () => TaxRuleVersion,
  TenantCurrency: () => TenantCurrency,
  TraderOverride: () => TraderOverride,
  TradingReplayRun: () => TradingReplayRun,
  Venue: () => Venue,
  WagerExposureAllocation: () => WagerExposureAllocation,
  WagerPart: () => WagerPart,
  WebhookDelivery: () => WebhookDelivery,
  WebhookEndpoint: () => WebhookEndpoint
});
var import_core6, import_access10, import_fields7, list6, requiredText3, optionalText, requiredTime, relation, optionalRelation, tenant3, status2, scopedAccess3, scoped, internal, LegalEntity, CurrencyDefinition, TenantCurrency, JurisdictionPolicyVersion, HouseRuleVersion, FeatureFlag, ConfigDefinition, BrandLocale, OperatorChannel, AccessReview, Region, Season, CompetitionStage, Venue, MarketDefinition, EventScheduleChange, FeedHealthSnapshot, CorrelationGroup, CorrelationRule, TraderOverride, TradingReplayRun, WagerExposureAllocation, WagerPart, SettlementRun, SettlementLine, CashOutAcceptance, SafeguardingAccount, SafeguardingReconciliation, LedgerAdjustmentRequest, TaxRuleVersion, PlayerStatement, Promotion, PromotionRuleVersion, CampaignBudget, BonusAward, BonusTransaction, PromotionRedemption, CustomerCredential, CustomerDevice, CustomerRecoveryToken, CustomerFavorite, CustomerPrivacyRequest, ScreeningHit, AffordabilityAssessment, AccountClosure, SupportCase, SupportCaseEvent, IntegrityCase, WebhookEndpoint, WebhookDelivery, IntegrationDeliveryAttempt, ProviderHealthSample, AdapterCertificationRun, Notification, RetentionPolicyVersion, RetentionExecution, ReportArtifact, AffiliateAttribution, PamSubjectMapping, DataExport;
var init_SportsbookFull = __esm({
  "features/keystone/models/SportsbookFull.ts"() {
    "use strict";
    import_core6 = require("@keystone-6/core");
    import_access10 = require("@keystone-6/core/access");
    import_fields7 = require("@keystone-6/core/fields");
    init_access();
    init_trackingFields();
    list6 = (config2) => (0, import_core6.list)({ ...config2, ui: { hideNavigation: true, hideCreate: true, hideDelete: true, ...config2.ui }, graphql: { ...config2.graphql, maxTake: 100 } });
    requiredText3 = () => (0, import_fields7.text)({ validation: { isRequired: true } });
    optionalText = () => (0, import_fields7.text)();
    requiredTime = () => (0, import_fields7.timestamp)({ validation: { isRequired: true } });
    relation = (ref2) => (0, import_fields7.relationship)({ ref: ref2, many: false, validation: { isRequired: true } });
    optionalRelation = (ref2) => (0, import_fields7.relationship)({ ref: ref2, many: false });
    tenant3 = () => (0, import_fields7.relationship)({ ref: "Tenant", many: false, validation: { isRequired: true }, access: { create: import_access10.denyAll, update: import_access10.denyAll } });
    status2 = (values, defaultValue = values[0]) => (0, import_fields7.select)({ type: "enum", options: values.map((value) => ({ label: value, value })), defaultValue });
    scopedAccess3 = (capability) => ({ operation: { query: currentReadCapability(capability), create: import_access10.denyAll, update: import_access10.denyAll, delete: import_access10.denyAll }, filter: { query: currentTenantScope } });
    scoped = (capability, fields) => list6({ access: scopedAccess3(capability), fields: { tenant: tenant3(), ...fields, ...trackingFields } });
    internal = (fields) => list6({ access: { operation: { query: import_access10.denyAll, create: import_access10.denyAll, update: import_access10.denyAll, delete: import_access10.denyAll } }, graphql: { omit: true }, ui: { isHidden: true }, fields: { ...fields, ...trackingFields } });
    LegalEntity = scoped("canManageSportsbook", {
      name: requiredText3(),
      countryCode: requiredText3(),
      registrationReference: requiredText3(),
      status: status2(["PENDING", "ACTIVE", "SUSPENDED", "CLOSED"])
    });
    CurrencyDefinition = list6({
      access: { operation: { query: currentCapability("canManageSportsbook"), create: import_access10.denyAll, update: import_access10.denyAll, delete: import_access10.denyAll } },
      fields: { code: (0, import_fields7.text)({ validation: { isRequired: true }, isIndexed: "unique" }), exponent: (0, import_fields7.integer)({ validation: { isRequired: true } }), name: requiredText3(), status: status2(["ACTIVE", "INACTIVE"]), ...trackingFields }
    });
    TenantCurrency = scoped("canManageSportsbook", {
      currency: relation("CurrencyDefinition"),
      depositsEnabled: (0, import_fields7.checkbox)({ defaultValue: false }),
      withdrawalsEnabled: (0, import_fields7.checkbox)({ defaultValue: false }),
      wageringEnabled: (0, import_fields7.checkbox)({ defaultValue: false }),
      defaultForBrand: (0, import_fields7.checkbox)({ defaultValue: false }),
      status: status2(["PENDING", "ACTIVE", "SUSPENDED"])
    });
    JurisdictionPolicyVersion = scoped("canManageSportsbook", {
      jurisdiction: relation("Jurisdiction"),
      version: (0, import_fields7.integer)({ validation: { isRequired: true } }),
      authorityCitation: requiredText3(),
      policyDocument: (0, import_fields7.json)(),
      effectiveFrom: requiredTime(),
      effectiveTo: (0, import_fields7.timestamp)(),
      status: status2(["DRAFT", "APPROVED", "ACTIVE", "RETIRED"]),
      approvedBy: optionalText(),
      approvedAt: (0, import_fields7.timestamp)(),
      evidenceHash: requiredText3()
    });
    HouseRuleVersion = scoped("canManageSportsbook", {
      name: requiredText3(),
      version: (0, import_fields7.integer)({ validation: { isRequired: true } }),
      sportKey: optionalText(),
      marketDefinitionKey: optionalText(),
      rules: (0, import_fields7.json)(),
      semanticHash: requiredText3(),
      effectiveFrom: requiredTime(),
      effectiveTo: (0, import_fields7.timestamp)(),
      status: status2(["DRAFT", "APPROVED", "ACTIVE", "RETIRED"]),
      approvalRequest: optionalRelation("ApprovalRequest")
    });
    FeatureFlag = scoped("canManageSportsbook", {
      key: requiredText3(),
      description: requiredText3(),
      enabled: (0, import_fields7.checkbox)({ defaultValue: false }),
      scopeType: status2(["TENANT", "BRAND", "JURISDICTION", "CHANNEL"]),
      scopeId: requiredText3(),
      safeDefault: (0, import_fields7.checkbox)({ defaultValue: false }),
      ownerId: requiredText3(),
      expiresAt: (0, import_fields7.timestamp)(),
      approvalRequest: optionalRelation("ApprovalRequest")
    });
    ConfigDefinition = scoped("canManageSportsbook", {
      key: requiredText3(),
      valueType: status2(["STRING", "INTEGER", "MONEY", "BOOLEAN", "JSON"]),
      mergeStrategy: status2(["REPLACE", "MIN", "MAX", "UNION", "DENY_WINS"]),
      allowedScopes: (0, import_fields7.json)(),
      validationSchema: (0, import_fields7.json)(),
      secret: (0, import_fields7.checkbox)({ defaultValue: false }),
      description: requiredText3()
    });
    BrandLocale = scoped("canManageSportsbook", {
      brand: relation("Brand"),
      locale: requiredText3(),
      language: requiredText3(),
      timezone: requiredText3(),
      termsVersion: requiredText3(),
      termsContentHash: requiredText3(),
      default: (0, import_fields7.checkbox)({ defaultValue: false }),
      status: status2(["DRAFT", "ACTIVE", "RETIRED"])
    });
    OperatorChannel = scoped("canManageSportsbook", {
      legalEntity: relation("LegalEntity"),
      operatorJurisdiction: relation("OperatorJurisdiction"),
      brand: relation("Brand"),
      key: requiredText3(),
      type: status2(["WEB", "MOBILE_WEB", "NATIVE", "RETAIL", "PAM"]),
      status: status2(["PENDING", "ACTIVE", "SUSPENDED"]),
      capabilities: (0, import_fields7.json)()
    });
    AccessReview = scoped("canManageRoles", {
      scopeType: requiredText3(),
      scopeId: requiredText3(),
      status: status2(["OPEN", "IN_REVIEW", "APPROVED", "REMEDIATION", "CLOSED"]),
      openedBy: requiredText3(),
      reviewerId: optionalText(),
      findings: (0, import_fields7.json)(),
      dueAt: requiredTime(),
      completedAt: (0, import_fields7.timestamp)()
    });
    Region = scoped("canTrade", { key: requiredText3(), name: requiredText3(), countryCodes: (0, import_fields7.json)(), status: status2(["ACTIVE", "INACTIVE"]) });
    Season = scoped("canTrade", { competition: relation("Competition"), key: requiredText3(), name: requiredText3(), startsAt: requiredTime(), endsAt: requiredTime(), status: status2(["SCHEDULED", "ACTIVE", "COMPLETE", "CANCELLED"]) });
    CompetitionStage = scoped("canTrade", { season: relation("Season"), key: requiredText3(), name: requiredText3(), sortOrder: (0, import_fields7.integer)({ validation: { isRequired: true } }), status: status2(["SCHEDULED", "ACTIVE", "COMPLETE"]) });
    Venue = scoped("canTrade", { key: requiredText3(), name: requiredText3(), countryCode: requiredText3(), timezone: requiredText3(), address: (0, import_fields7.json)(), status: status2(["ACTIVE", "INACTIVE"]) });
    MarketDefinition = scoped("canTrade", { key: requiredText3(), name: requiredText3(), sportKey: requiredText3(), parametersSchema: (0, import_fields7.json)(), gradingRuleFamily: requiredText3(), allowedPhases: (0, import_fields7.json)(), status: status2(["DRAFT", "ACTIVE", "RETIRED"]), version: (0, import_fields7.integer)({ validation: { isRequired: true } }) });
    EventScheduleChange = scoped("canTrade", { event: relation("Event"), fromStartAt: requiredTime(), toStartAt: requiredTime(), reasonCode: requiredText3(), source: requiredText3(), actorId: requiredText3(), evidenceHash: requiredText3() });
    FeedHealthSnapshot = scoped("canManageIntegrations", { providerConnection: relation("ProviderConnection"), scopeType: requiredText3(), scopeId: requiredText3(), status: status2(["HEALTHY", "DEGRADED", "STALE", "GAPPED", "DOWN"]), heartbeatAt: (0, import_fields7.timestamp)(), lagMs: (0, import_fields7.integer)(), lastSequence: optionalText(), gapFrom: optionalText(), gapTo: optionalText(), checkedAt: requiredTime(), actionTaken: optionalText() });
    CorrelationGroup = scoped("canManageRisk", { key: requiredText3(), name: requiredText3(), sportKey: requiredText3(), status: status2(["DRAFT", "ACTIVE", "RETIRED"]), version: (0, import_fields7.integer)({ validation: { isRequired: true } }) });
    CorrelationRule = scoped("canManageRisk", { group: relation("CorrelationGroup"), leftPattern: (0, import_fields7.json)(), rightPattern: (0, import_fields7.json)(), decision: status2(["ALLOW", "DENY", "PROVIDER_PRICE_REQUIRED"]), reasonCode: requiredText3(), priority: (0, import_fields7.integer)({ validation: { isRequired: true } }) });
    TraderOverride = scoped("canTrade", { targetType: requiredText3(), targetId: requiredText3(), overrideType: status2(["PRICE", "LINE", "STATUS", "MAX_STAKE", "MAX_PAYOUT", "MAX_LIABILITY", "CASH_OUT"]), value: (0, import_fields7.json)(), reasonCode: requiredText3(), startsAt: requiredTime(), expiresAt: requiredTime(), status: status2(["PENDING", "ACTIVE", "EXPIRED", "REVOKED"]), requesterId: requiredText3(), approvalRequest: optionalRelation("ApprovalRequest") });
    TradingReplayRun = scoped("canManageIntegrations", { providerConnection: relation("ProviderConnection"), scopeType: requiredText3(), scopeId: requiredText3(), frontier: requiredText3(), adapterVersion: requiredText3(), normalizerVersion: requiredText3(), ruleVersion: requiredText3(), inputHash: requiredText3(), outputHash: optionalText(), comparison: (0, import_fields7.json)(), dryRun: (0, import_fields7.checkbox)({ defaultValue: true }), status: status2(["PENDING", "RUNNING", "MATCHED", "DIFFERENT", "FAILED"]), completedAt: (0, import_fields7.timestamp)() });
    WagerExposureAllocation = scoped("canManageRisk", { wager: relation("Wager"), market: relation("Market"), stakeMinor: requiredText3(), liabilityMinor: requiredText3(), remainingStakeMinor: requiredText3(), remainingLiabilityMinor: requiredText3(), version: (0, import_fields7.integer)({ validation: { isRequired: true } }), status: status2(["OPEN", "PARTIALLY_CLOSED", "CLOSED"]) });
    WagerPart = scoped("canManageRisk", { wager: relation("Wager"), partIndex: (0, import_fields7.integer)({ validation: { isRequired: true } }), combinationKey: requiredText3(), stakeMinor: requiredText3(), decimalOdds: requiredText3(), potentialReturnMinor: requiredText3(), status: status2(["OPEN", "GRADED", "SETTLED", "CASHED_OUT", "VOID"]), gradeSummary: (0, import_fields7.json)(), settlement: optionalRelation("Settlement") });
    SettlementRun = scoped("canManageRisk", { triggerType: status2(["RESULT_APPROVED", "CORRECTION", "MANUAL_REPLAY"]), resultVersion: relation("ResultVersion"), inputHash: requiredText3(), status: status2(["PENDING", "RUNNING", "COMPLETED", "FAILED"]), wagersConsidered: (0, import_fields7.integer)({ defaultValue: 0 }), wagersSettled: (0, import_fields7.integer)({ defaultValue: 0 }), startedAt: requiredTime(), completedAt: (0, import_fields7.timestamp)(), errorSummary: optionalText() });
    SettlementLine = scoped("canManageRisk", { settlement: relation("Settlement"), wagerPart: optionalRelation("WagerPart"), wagerLeg: optionalRelation("WagerLeg"), lineType: status2(["STAKE_RETURN", "PROFIT", "LOSS", "VOID", "PUSH", "DEAD_HEAT", "TAX", "ROUNDING"]), amountMinor: requiredText3(), unroundedValue: requiredText3(), scale: (0, import_fields7.integer)({ validation: { isRequired: true } }), roundingRule: requiredText3(), residualMinor: requiredText3(), trace: (0, import_fields7.json)() });
    CashOutAcceptance = scoped("canManageRisk", { offer: relation("CashOutOffer"), wager: relation("Wager"), player: relation("Player"), amountMinor: requiredText3(), currency: requiredText3(), portionNumerator: requiredText3(), portionDenominator: requiredText3(), wagerVersion: (0, import_fields7.integer)({ validation: { isRequired: true } }), acceptedAt: requiredTime(), journalTransaction: relation("JournalTransaction"), status: status2(["ACCEPTED", "REVERSED"]), reversalOf: optionalRelation("CashOutAcceptance"), idempotencyKey: requiredText3(), evidenceHash: requiredText3() });
    SafeguardingAccount = scoped("canManageFinance", { legalEntity: relation("LegalEntity"), providerConnection: optionalRelation("ProviderConnection"), accountReference: requiredText3(), classification: status2(["NOT_PROTECTED", "MEDIUM_PROTECTION", "HIGH_PROTECTION", "TRUST"]), currency: requiredText3(), status: status2(["ACTIVE", "SUSPENDED", "CLOSED"]), disclosureVersion: requiredText3() });
    SafeguardingReconciliation = scoped("canManageFinance", { safeguardingAccount: relation("SafeguardingAccount"), asOf: requiredTime(), safeguardedAssetMinor: requiredText3(), playerLiabilityMinor: requiredText3(), differenceMinor: requiredText3(), status: status2(["MATCHED", "SHORTFALL", "SURPLUS", "RESOLVED"]), evidenceHash: requiredText3(), reconciliationRun: optionalRelation("ReconciliationRun") });
    LedgerAdjustmentRequest = scoped("canManageFinance", { player: optionalRelation("Player"), account: relation("LedgerAccount"), amountMinor: requiredText3(), currency: requiredText3(), direction: status2(["DEBIT", "CREDIT"]), reasonCode: requiredText3(), evidence: (0, import_fields7.json)(), status: status2(["PENDING", "APPROVED", "POSTED", "REJECTED"]), requesterId: requiredText3(), approvalRequest: relation("ApprovalRequest"), journalTransaction: optionalRelation("JournalTransaction") });
    TaxRuleVersion = scoped("canManageFinance", { jurisdiction: relation("Jurisdiction"), key: requiredText3(), version: (0, import_fields7.integer)({ validation: { isRequired: true } }), basis: status2(["STAKE", "WINNINGS", "GGR", "PLAYER_WITHHOLDING", "PROMOTION"]), rateNumerator: requiredText3(), rateDenominator: requiredText3(), roundingRule: requiredText3(), effectiveFrom: requiredTime(), effectiveTo: (0, import_fields7.timestamp)(), status: status2(["DRAFT", "ACTIVE", "RETIRED"]), evidenceHash: requiredText3() });
    PlayerStatement = scoped("canManageFinance", { player: relation("Player"), periodStart: requiredTime(), periodEnd: requiredTime(), openingMinor: requiredText3(), closingMinor: requiredText3(), currency: requiredText3(), journalHash: requiredText3(), artifactReference: requiredText3(), status: status2(["GENERATING", "READY", "FAILED"]) });
    Promotion = scoped("canManageSportsbook", { key: requiredText3(), name: requiredText3(), description: requiredText3(), type: status2(["FREE_BET", "ODDS_BOOST", "DEPOSIT_MATCH", "CASHBACK"]), status: status2(["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED", "ENDED"]), startsAt: requiredTime(), endsAt: requiredTime(), jurisdiction: optionalRelation("Jurisdiction"), brand: optionalRelation("Brand"), budgetMinor: requiredText3(), currency: requiredText3(), termsVersion: requiredText3(), termsHash: requiredText3(), approvalRequest: optionalRelation("ApprovalRequest") });
    PromotionRuleVersion = scoped("canManageSportsbook", { promotion: relation("Promotion"), version: (0, import_fields7.integer)({ validation: { isRequired: true } }), eligibility: (0, import_fields7.json)(), economics: (0, import_fields7.json)(), wageringRequirements: (0, import_fields7.json)(), abuseControls: (0, import_fields7.json)(), contributionRules: (0, import_fields7.json)(), status: status2(["DRAFT", "ACTIVE", "RETIRED"]), effectiveFrom: requiredTime(), effectiveTo: (0, import_fields7.timestamp)(), evidenceHash: requiredText3() });
    CampaignBudget = scoped("canManageFinance", { promotion: relation("Promotion"), allocatedMinor: requiredText3(), awardedMinor: requiredText3(), redeemedMinor: requiredText3(), forfeitedMinor: requiredText3(), currency: requiredText3(), version: (0, import_fields7.integer)({ validation: { isRequired: true } }), status: status2(["ACTIVE", "EXHAUSTED", "CLOSED"]) });
    BonusAward = scoped("canManageFinance", { promotion: relation("Promotion"), ruleVersion: relation("PromotionRuleVersion"), player: relation("Player"), amountMinor: requiredText3(), remainingMinor: requiredText3(), currency: requiredText3(), awardType: status2(["FREE_BET", "BONUS_CASH", "ODDS_BOOST"]), stakeReturned: (0, import_fields7.checkbox)({ defaultValue: false }), status: status2(["AWARDED", "ACTIVE", "CONSUMED", "CONVERTED", "EXPIRED", "FORFEITED"]), awardedAt: requiredTime(), activatedAt: (0, import_fields7.timestamp)(), expiresAt: requiredTime(), idempotencyKey: requiredText3(), evidenceHash: requiredText3() });
    BonusTransaction = scoped("canManageFinance", { award: relation("BonusAward"), type: status2(["AWARD", "ACTIVATE", "RESERVE", "CONSUME", "RELEASE", "CONVERT", "EXPIRE", "FORFEIT", "REVERSE"]), amountMinor: requiredText3(), remainingMinor: requiredText3(), currency: requiredText3(), wager: optionalRelation("Wager"), journalTransaction: optionalRelation("JournalTransaction"), idempotencyKey: requiredText3(), evidenceHash: requiredText3() });
    PromotionRedemption = scoped("canManageSportsbook", { promotion: relation("Promotion"), ruleVersion: relation("PromotionRuleVersion"), player: relation("Player"), bonusAward: optionalRelation("BonusAward"), status: status2(["ELIGIBLE", "CLAIMED", "REJECTED", "REVERSED"]), reasonCode: optionalText(), idempotencyKey: requiredText3(), evidenceHash: requiredText3(), redeemedAt: requiredTime() });
    CustomerCredential = internal({ tenant: relation("Tenant"), player: relation("Player"), emailDigest: (0, import_fields7.text)({ validation: { isRequired: true }, isIndexed: "unique" }), emailMasked: requiredText3(), passwordHash: requiredText3(), passwordVersion: (0, import_fields7.integer)({ defaultValue: 1 }), status: status2(["PENDING_VERIFICATION", "ACTIVE", "LOCKED", "CLOSED"]), failedAttempts: (0, import_fields7.integer)({ defaultValue: 0 }), lockedUntil: (0, import_fields7.timestamp)(), verifiedAt: (0, import_fields7.timestamp)(), lastAuthenticatedAt: (0, import_fields7.timestamp)() });
    CustomerDevice = internal({ tenant: relation("Tenant"), player: relation("Player"), session: optionalRelation("CustomerSession"), deviceDigest: requiredText3(), label: requiredText3(), firstSeenAt: requiredTime(), lastSeenAt: requiredTime(), revokedAt: (0, import_fields7.timestamp)(), riskSignals: (0, import_fields7.json)() });
    CustomerRecoveryToken = internal({ tenant: relation("Tenant"), player: relation("Player"), tokenDigest: (0, import_fields7.text)({ validation: { isRequired: true }, isIndexed: "unique" }), purpose: status2(["VERIFY_EMAIL", "RESET_PASSWORD", "RECOVER_ACCOUNT"]), expiresAt: requiredTime(), consumedAt: (0, import_fields7.timestamp)(), attempts: (0, import_fields7.integer)({ defaultValue: 0 }) });
    CustomerFavorite = internal({ tenant: relation("Tenant"), player: relation("Player"), targetType: status2(["SPORT", "COMPETITION", "EVENT", "COMPETITOR"]), targetId: requiredText3(), createdByDevice: optionalText() });
    CustomerPrivacyRequest = scoped("canManageCompliance", { player: relation("Player"), type: status2(["ACCESS", "EXPORT", "CORRECT", "DELETE", "RESTRICT", "PORTABILITY"]), status: status2(["OPEN", "VERIFYING", "IN_PROGRESS", "COMPLETED", "DENIED"]), requestedAt: requiredTime(), dueAt: requiredTime(), completedAt: (0, import_fields7.timestamp)(), identityEvidenceHash: requiredText3(), artifactReference: optionalText(), decisionReason: optionalText() });
    ScreeningHit = scoped("canManageAml", { amlCase: relation("AMLCase"), providerConnection: relation("ProviderConnection"), screeningType: status2(["SANCTIONS", "PEP", "ADVERSE_MEDIA", "SOURCE_OF_FUNDS"]), matchToken: requiredText3(), status: status2(["POTENTIAL", "REVIEW", "CONFIRMED", "CLEARED", "FALSE_POSITIVE"]), dispositionReason: optionalText(), evidenceReference: requiredText3(), screenedAt: requiredTime(), resolvedAt: (0, import_fields7.timestamp)(), ownerId: optionalText() });
    AffordabilityAssessment = scoped("canManageCompliance", { player: relation("Player"), source: requiredText3(), riskBand: status2(["LOW", "MEDIUM", "HIGH", "PROHIBITED"]), evidenceReference: requiredText3(), assessedAt: requiredTime(), expiresAt: requiredTime(), decision: status2(["ALLOW", "RESTRICT", "REVIEW"]), reasonCode: requiredText3() });
    AccountClosure = scoped("canManageCompliance", { player: relation("Player"), requestedBy: requiredText3(), reasonCode: requiredText3(), requestedAt: requiredTime(), coolingEndsAt: (0, import_fields7.timestamp)(), status: status2(["REQUESTED", "REVIEW", "BLOCKED_FUNDS", "CLOSED", "CANCELLED"]), completedAt: (0, import_fields7.timestamp)(), evidenceHash: requiredText3() });
    SupportCase = scoped("canManageCompliance", { player: relation("Player"), wager: optionalRelation("Wager"), paymentIntent: optionalRelation("PaymentIntent"), dispute: optionalRelation("Dispute"), category: status2(["ACCOUNT", "WAGER", "PAYMENT", "RESPONSIBLE_GAMING", "PRIVACY", "TECHNICAL"]), priority: status2(["LOW", "NORMAL", "HIGH", "URGENT"]), status: status2(["OPEN", "TRIAGED", "WAITING_CUSTOMER", "WAITING_OPERATOR", "RESOLVED", "CLOSED"]), subject: requiredText3(), ownerId: optionalText(), openedAt: requiredTime(), resolvedAt: (0, import_fields7.timestamp)(), slaDueAt: requiredTime() });
    SupportCaseEvent = scoped("canManageCompliance", { supportCase: relation("SupportCase"), type: status2(["OPENED", "NOTE", "CUSTOMER_MESSAGE", "OPERATOR_MESSAGE", "ESCALATED", "LINKED", "RESOLVED", "REOPENED"]), actorType: status2(["PLAYER", "STAFF", "SYSTEM", "PROVIDER"]), actorId: requiredText3(), body: requiredText3(), evidenceHash: requiredText3(), visibility: status2(["CUSTOMER", "INTERNAL", "RESTRICTED"]) });
    IntegrityCase = scoped("canManageCompliance", { player: optionalRelation("Player"), event: optionalRelation("Event"), wager: optionalRelation("Wager"), providerConnection: optionalRelation("ProviderConnection"), type: status2(["SUSPICIOUS_BETTING", "COLLUSION", "INSIDER", "RESULT_DISAGREEMENT", "PROHIBITED_PARTICIPANT"]), status: status2(["OPEN", "INVESTIGATING", "REPORTED", "CLEARED", "CLOSED"]), severity: status2(["LOW", "MEDIUM", "HIGH", "CRITICAL"]), restrictedEvidence: (0, import_fields7.json)(), ownerId: optionalText(), reportedAt: (0, import_fields7.timestamp)(), closedAt: (0, import_fields7.timestamp)() });
    WebhookEndpoint = scoped("canManageIntegrations", { name: requiredText3(), url: requiredText3(), secretReference: requiredText3(), eventTypes: (0, import_fields7.json)(), status: status2(["PENDING", "ACTIVE", "DEGRADED", "DISABLED"]), failureCount: (0, import_fields7.integer)({ defaultValue: 0 }), disabledAt: (0, import_fields7.timestamp)(), approvalRequest: optionalRelation("ApprovalRequest") });
    WebhookDelivery = scoped("canManageIntegrations", { endpoint: relation("WebhookEndpoint"), deliveryId: requiredText3(), eventType: requiredText3(), eventVersion: requiredText3(), payloadHash: requiredText3(), signatureKeyId: requiredText3(), status: status2(["PENDING", "PROCESSING", "DELIVERED", "FAILED", "DEAD"]), attempts: (0, import_fields7.integer)({ defaultValue: 0 }), availableAt: requiredTime(), deliveredAt: (0, import_fields7.timestamp)(), lastResponseCode: (0, import_fields7.integer)(), lastError: optionalText() });
    IntegrationDeliveryAttempt = scoped("canManageIntegrations", { delivery: relation("WebhookDelivery"), attempt: (0, import_fields7.integer)({ validation: { isRequired: true } }), requestedAt: requiredTime(), completedAt: (0, import_fields7.timestamp)(), responseCode: (0, import_fields7.integer)(), latencyMs: (0, import_fields7.integer)(), responseHash: optionalText(), errorClass: optionalText() });
    ProviderHealthSample = scoped("canManageIntegrations", { providerConnection: relation("ProviderConnection"), capability: requiredText3(), status: status2(["HEALTHY", "DEGRADED", "DOWN"]), latencyMs: (0, import_fields7.integer)(), errorRateBasisPoints: (0, import_fields7.integer)(), sequenceLag: (0, import_fields7.integer)(), oldestWebhookAgeMs: (0, import_fields7.integer)(), reconciliationDifferenceMinor: optionalText(), checkedAt: requiredTime(), details: (0, import_fields7.json)() });
    AdapterCertificationRun = scoped("canManageIntegrations", { providerConnection: relation("ProviderConnection"), adapterId: requiredText3(), adapterVersion: requiredText3(), suiteVersion: requiredText3(), scenarios: (0, import_fields7.json)(), passed: (0, import_fields7.integer)({ defaultValue: 0 }), failed: (0, import_fields7.integer)({ defaultValue: 0 }), status: status2(["PENDING", "RUNNING", "PASSED", "FAILED"]), inputHash: requiredText3(), artifactReference: optionalText(), startedAt: requiredTime(), completedAt: (0, import_fields7.timestamp)() });
    Notification = scoped("canManageIntegrations", { player: optionalRelation("Player"), user: optionalRelation("User"), channel: status2(["EMAIL", "SMS", "PUSH", "IN_APP", "WEBHOOK"]), templateKey: requiredText3(), templateVersion: requiredText3(), locale: requiredText3(), payload: (0, import_fields7.json)(), status: status2(["PENDING", "SENT", "DELIVERED", "FAILED", "SUPPRESSED"]), consentEvidenceHash: optionalText(), providerConnection: optionalRelation("ProviderConnection"), externalReference: optionalText(), sentAt: (0, import_fields7.timestamp)() });
    RetentionPolicyVersion = scoped("canManageCompliance", { recordClass: requiredText3(), jurisdiction: optionalRelation("Jurisdiction"), version: (0, import_fields7.integer)({ validation: { isRequired: true } }), retentionDays: (0, import_fields7.integer)({ validation: { isRequired: true } }), archiveDays: (0, import_fields7.integer)(), deletionMode: status2(["DELETE", "TOKENIZE", "CRYPTO_SHRED", "PRESERVE"]), legalHoldWins: (0, import_fields7.checkbox)({ defaultValue: true }), effectiveFrom: requiredTime(), effectiveTo: (0, import_fields7.timestamp)(), status: status2(["DRAFT", "ACTIVE", "RETIRED"]), evidenceHash: requiredText3() });
    RetentionExecution = scoped("canManageCompliance", { policyVersion: relation("RetentionPolicyVersion"), windowFrom: requiredTime(), windowTo: requiredTime(), candidateCount: (0, import_fields7.integer)({ defaultValue: 0 }), heldCount: (0, import_fields7.integer)({ defaultValue: 0 }), archivedCount: (0, import_fields7.integer)({ defaultValue: 0 }), deletedCount: (0, import_fields7.integer)({ defaultValue: 0 }), status: status2(["DRY_RUN", "PENDING_APPROVAL", "APPROVED", "COMPLETED", "FAILED"]), dryRunHash: requiredText3(), approvalRequest: optionalRelation("ApprovalRequest"), artifactReference: optionalText(), completedAt: (0, import_fields7.timestamp)() });
    ReportArtifact = scoped("canManageCompliance", { report: optionalRelation("ComplianceReport"), type: requiredText3(), format: status2(["JSON", "CSV", "PDF", "XML"]), schemaVersion: requiredText3(), rowCount: (0, import_fields7.integer)({ defaultValue: 0 }), contentHash: requiredText3(), storageReference: requiredText3(), encryptionKeyReference: requiredText3(), generatedAt: requiredTime(), expiresAt: (0, import_fields7.timestamp)(), status: status2(["READY", "EXPIRED", "REVOKED"]) });
    AffiliateAttribution = scoped("canManageSportsbook", { player: relation("Player"), affiliateReference: requiredText3(), campaignReference: requiredText3(), clickReference: optionalText(), attributedAt: requiredTime(), status: status2(["PENDING", "ATTRIBUTED", "REJECTED", "REVERSED"]), evidenceHash: requiredText3() });
    PamSubjectMapping = scoped("canManageIntegrations", { providerConnection: relation("ProviderConnection"), externalSubjectDigest: requiredText3(), player: relation("Player"), walletMode: status2(["OPENFRONT", "PAM", "TRANSFER"]), status: status2(["ACTIVE", "SUSPENDED", "REVOKED"]), evidenceHash: requiredText3() });
    DataExport = scoped("canReadAudit", { requestedBy: requiredText3(), type: status2(["AUDIT", "WAGERS", "FINANCE", "CUSTOMERS", "REGULATORY", "PRIVACY"]), scope: (0, import_fields7.json)(), classification: status2(["INTERNAL", "CONFIDENTIAL", "RESTRICTED_PII", "RESTRICTED_FINANCIAL", "RESTRICTED_REGULATORY"]), status: status2(["PENDING", "GENERATING", "READY", "EXPIRED", "REVOKED"]), rowCount: (0, import_fields7.integer)({ defaultValue: 0 }), contentHash: optionalText(), storageReference: optionalText(), expiresAt: requiredTime(), approvalRequest: optionalRelation("ApprovalRequest") });
  }
});

// features/keystone/mcp-oauth/core.ts
function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters long");
  return value;
}
function randomToken(prefix, bytes = 32) {
  return `${prefix}${import_node_crypto2.default.randomBytes(bytes).toString("base64url")}`;
}
function digestToken(token, purpose = "mcp-oauth-token") {
  return import_node_crypto2.default.createHmac("sha256", secret()).update(`${purpose}\0${token}`, "utf8").digest("hex");
}
function bearerToken(header) {
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== "string") return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(value);
  return match ? match[1] : null;
}
function isMcpAccessToken(token) {
  return typeof token === "string" && token.startsWith(MCP_ACCESS_PREFIX) && token.length > MCP_ACCESS_PREFIX.length;
}
function storedScopes(value) {
  return Array.isArray(value) ? MCP_SCOPES.filter((scope) => value.includes(scope)) : [];
}
var import_node_crypto2, MCP_SCOPES, MCP_ACCESS_PREFIX, ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_MS, AUTHORIZATION_CODE_TTL_MS, CONSENT_TICKET_TTL_MS;
var init_core = __esm({
  "features/keystone/mcp-oauth/core.ts"() {
    "use strict";
    import_node_crypto2 = __toESM(require("node:crypto"));
    MCP_SCOPES = ["mcp:read", "mcp:write"];
    MCP_ACCESS_PREFIX = "mcp_at_";
    ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
    REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
    AUTHORIZATION_CODE_TTL_MS = 5 * 60 * 1e3;
    CONSENT_TICKET_TTL_MS = 10 * 60 * 1e3;
  }
});

// features/keystone/models/OAuthApp.ts
var import_core7, import_fields8, OAuthApp;
var init_OAuthApp = __esm({
  "features/keystone/models/OAuthApp.ts"() {
    "use strict";
    import_core7 = require("@keystone-6/core");
    import_fields8 = require("@keystone-6/core/fields");
    init_access();
    init_trackingFields();
    init_core();
    OAuthApp = (0, import_core7.list)({
      access: {
        operation: {
          query: permissions.canManagePeople,
          create: permissions.canManagePeople,
          update: permissions.canManagePeople,
          delete: permissions.canManagePeople
        }
      },
      fields: {
        name: (0, import_fields8.text)({
          validation: {
            isRequired: true
          }
        }),
        clientId: (0, import_fields8.text)({
          isIndexed: "unique",
          hooks: {
            resolveInput: ({ operation, resolvedData }) => {
              if (operation === "create" && !resolvedData.clientId) {
                return randomToken("mcp_cl_", 18);
              }
              return resolvedData.clientId;
            }
          },
          ui: {
            createView: { fieldMode: "hidden" },
            itemView: { fieldMode: "read" },
            description: "Auto-generated unique identifier for your application."
          }
        }),
        clientSecret: (0, import_fields8.text)({
          access: {
            read: () => false
          },
          hooks: {
            resolveInput: ({ resolvedData }) => {
              if (resolvedData.clientSecret) {
                return digestToken(resolvedData.clientSecret, "oauth-client-secret");
              }
              return void 0;
            }
          },
          ui: {
            createView: { fieldMode: "hidden" },
            itemView: { fieldMode: "hidden" },
            description: "Stored only as a digest. Public MCP clients have no secret."
          }
        }),
        tokenEndpointAuthMethod: (0, import_fields8.select)({
          options: [
            { label: "Client secret (POST)", value: "client_secret_post" },
            { label: "Client secret (Basic)", value: "client_secret_basic" },
            { label: "None (public PKCE client)", value: "none" }
          ],
          defaultValue: "client_secret_post",
          ui: {
            description: "How the app authenticates at the token endpoint. MCP clients are public (none)."
          }
        }),
        redirectUris: (0, import_fields8.json)({
          defaultValue: [],
          ui: {
            description: "Array of allowed redirect URIs for OAuth callbacks"
          }
        }),
        scopes: (0, import_fields8.json)({
          defaultValue: [...MCP_SCOPES],
          ui: {
            description: "Array of allowed OAuth scopes. MCP scopes only narrow the signed-in user's own access."
          }
        }),
        webhookUrl: (0, import_fields8.text)({
          ui: {
            description: "URL to receive webhook notifications"
          }
        }),
        status: (0, import_fields8.select)({
          options: [
            { label: "Active", value: "active" },
            { label: "Suspended", value: "suspended" },
            { label: "Pending", value: "pending" }
          ],
          defaultValue: "active"
        }),
        installUrl: (0, import_fields8.text)({
          ui: {
            description: "URL where users can install this app"
          }
        }),
        uninstallUrl: (0, import_fields8.text)({
          ui: {
            description: "URL to handle app uninstallation"
          }
        }),
        description: (0, import_fields8.text)({
          ui: {
            displayMode: "textarea"
          }
        }),
        metadata: (0, import_fields8.json)({
          defaultValue: {},
          ui: {
            description: "Additional app-specific configuration and settings"
          }
        }),
        developerEmail: (0, import_fields8.text)(),
        privacyPolicyUrl: (0, import_fields8.text)(),
        termsOfServiceUrl: (0, import_fields8.text)(),
        supportUrl: (0, import_fields8.text)(),
        ...trackingFields
      },
      ui: {
        labelField: "name",
        listView: {
          initialColumns: ["name", "clientId", "status", "createdAt"]
        }
      }
    });
  }
});

// features/keystone/models/OAuthToken.ts
var import_core9, import_fields9, digestTokenInput, OAuthToken;
var init_OAuthToken = __esm({
  "features/keystone/models/OAuthToken.ts"() {
    "use strict";
    import_core9 = require("@keystone-6/core");
    import_fields9 = require("@keystone-6/core/fields");
    init_access();
    init_trackingFields();
    init_core();
    digestTokenInput = {
      resolveInput: ({ resolvedData, fieldKey }) => resolvedData[fieldKey] ? digestToken(resolvedData[fieldKey]) : resolvedData[fieldKey]
    };
    OAuthToken = (0, import_core9.list)({
      access: {
        operation: {
          query: permissions.canManagePeople,
          create: permissions.canManagePeople,
          update: permissions.canManagePeople,
          delete: permissions.canManagePeople
        }
      },
      fields: {
        tokenType: (0, import_fields9.select)({
          options: [
            { label: "Authorization Code", value: "authorization_code" },
            { label: "Access Token", value: "access_token" },
            { label: "Refresh Token", value: "refresh_token" }
          ],
          validation: {
            isRequired: true
          }
        }),
        token: (0, import_fields9.text)({
          access: { read: () => false },
          validation: {
            isRequired: true
          },
          isIndexed: "unique",
          hooks: digestTokenInput
        }),
        clientId: (0, import_fields9.text)({
          validation: {
            isRequired: true
          },
          isIndexed: true
        }),
        user: (0, import_fields9.relationship)({
          ref: "User",
          ui: {
            description: "The user who authorized this token"
          }
        }),
        scopes: (0, import_fields9.json)({
          defaultValue: [],
          ui: {
            description: "Array of granted scopes"
          }
        }),
        redirectUri: (0, import_fields9.text)({
          ui: {
            description: "The redirect URI used during authorization"
          }
        }),
        resource: (0, import_fields9.text)({
          ui: {
            description: "The MCP endpoint (RFC 8707 resource) this grant is for"
          }
        }),
        expiresAt: (0, import_fields9.timestamp)({
          ui: {
            description: "When this token expires"
          }
        }),
        isRevoked: (0, import_fields9.select)({
          options: [
            { label: "Active", value: "false" },
            { label: "Revoked", value: "true" }
          ],
          defaultValue: "false"
        }),
        authorizationCode: (0, import_fields9.text)({
          access: { read: () => false },
          hooks: digestTokenInput,
          ui: {
            description: "The authorization code that was exchanged for this token (for access tokens)"
          }
        }),
        refreshToken: (0, import_fields9.text)({
          access: { read: () => false },
          hooks: digestTokenInput,
          ui: {
            description: "Associated refresh token (for access tokens)"
          }
        }),
        accessToken: (0, import_fields9.text)({
          access: { read: () => false },
          hooks: digestTokenInput,
          ui: {
            description: "Associated access token (for refresh tokens)"
          }
        }),
        state: (0, import_fields9.text)({
          ui: {
            description: "OAuth state parameter for CSRF protection"
          }
        }),
        codeChallenge: (0, import_fields9.text)({
          ui: {
            description: "PKCE code challenge"
          }
        }),
        codeChallengeMethod: (0, import_fields9.select)({
          options: [
            { label: "Plain", value: "plain" },
            { label: "SHA256", value: "S256" }
          ],
          ui: {
            description: "PKCE code challenge method"
          }
        }),
        ...trackingFields
      },
      ui: {
        labelField: "clientId",
        listView: {
          initialColumns: ["tokenType", "clientId", "user", "scopes", "expiresAt", "isRevoked"]
        }
      }
    });
  }
});

// features/keystone/models/index.ts
var rawModels, userLookups, sharedUserContext, models;
var init_models = __esm({
  "features/keystone/models/index.ts"() {
    "use strict";
    init_User();
    init_Role();
    init_Sportsbook();
    init_SportsbookP0();
    init_Customer();
    init_SportsbookFull();
    init_OAuthApp();
    init_OAuthToken();
    rawModels = {
      User,
      Role,
      ...Sportsbook_exports,
      ...SportsbookP0_exports,
      ...Customer_exports,
      ...SportsbookFull_exports,
      OAuthApp,
      OAuthToken
    };
    userLookups = /* @__PURE__ */ new WeakMap();
    sharedUserContext = (context) => {
      const cache = userLookups.get(context) ?? /* @__PURE__ */ new Map();
      userLookups.set(context, cache);
      const findUnique = (args) => {
        const key2 = JSON.stringify(args);
        if (!cache.has(key2)) cache.set(key2, context.prisma.user.findUnique(args));
        return cache.get(key2);
      };
      return { ...context, prisma: { user: { findUnique } } };
    };
    models = Object.fromEntries(Object.entries(rawModels).map(([key2, config2]) => {
      const operationQuery = config2?.access?.operation?.query;
      const filterQuery = config2?.access?.filter?.query;
      if (typeof operationQuery !== "function" && typeof filterQuery !== "function") return [key2, config2];
      const existing = config2?.ui?.isHidden;
      const isHidden = async (args) => {
        if (existing === true || typeof existing === "function" && await existing(args)) return true;
        try {
          const checked = { ...args, context: args.context ? sharedUserContext(args.context) : args.context };
          if (typeof operationQuery === "function" && !await operationQuery(checked)) return true;
          return typeof filterQuery === "function" && await filterQuery(checked) === false;
        } catch {
          return false;
        }
      };
      return [key2, { ...config2, ui: { ...config2.ui ?? {}, isHidden } }];
    }));
  }
});

// features/keystone/ui-create-access.ts
function createRule(access) {
  if (typeof access === "function") return access;
  const operation = access?.operation;
  if (typeof operation === "function") return operation;
  if (typeof operation?.create === "function") return operation.create;
  return void 0;
}
async function createAllowed(listKey, list9, args) {
  const rule = createRule(list9.access);
  if (!rule) return true;
  try {
    return Boolean(await rule({ session: args.session, context: args.context, listKey, operation: "create" }));
  } catch {
    return false;
  }
}
function withCreateAwareUi(lists) {
  const out = {};
  for (const [listKey, list9] of Object.entries(lists)) {
    if (list9.ui?.hideCreate !== void 0 || !createRule(list9.access)) {
      out[listKey] = list9;
      continue;
    }
    out[listKey] = {
      ...list9,
      ui: {
        ...list9.ui,
        hideCreate: async (args) => !await createAllowed(listKey, list9, args)
      }
    };
  }
  return out;
}
function updateOperationRule(access) {
  if (typeof access === "function") return access;
  const rules2 = access?.operation;
  if (typeof rules2 === "function") return rules2;
  if (typeof rules2?.update === "function") return rules2.update;
  return void 0;
}
function updateFilterRule(access) {
  const filter = access?.filter;
  return typeof filter?.update === "function" ? filter.update : void 0;
}
async function itemUpdateAllowed(listKey, list9, args) {
  const operation = updateOperationRule(list9.access);
  if (operation) {
    try {
      if (!await operation({ session: args.session, context: args.context, listKey, operation: "update" })) return false;
    } catch {
      return false;
    }
  }
  const filterRule = updateFilterRule(list9.access);
  if (!filterRule || args.item?.id == null) return true;
  try {
    const filter = await filterRule({ session: args.session, context: args.context, listKey, operation: "update" });
    if (filter === true) return true;
    if (filter === false) return false;
    if (!filter || typeof filter !== "object") return true;
    const count = await args.context.sudo().db[listKey].count({ where: { AND: [{ id: { equals: String(args.item.id) } }, filter] } });
    return count > 0;
  } catch {
    return true;
  }
}
function withItemViewAwareUi(lists) {
  const out = {};
  for (const [listKey, list9] of Object.entries(lists)) {
    const itemView = list9.ui?.itemView ?? {};
    if (itemView.defaultFieldMode !== void 0 || !updateOperationRule(list9.access) && !updateFilterRule(list9.access)) {
      out[listKey] = list9;
      continue;
    }
    out[listKey] = {
      ...list9,
      ui: {
        ...list9.ui,
        itemView: {
          ...itemView,
          // Called once per field; one decision per request and item.
          defaultFieldMode: (args) => {
            const decide = () => itemUpdateAllowed(listKey, list9, args).then((ok) => ok ? "edit" : "read");
            if (!args.context || typeof args.context !== "object") return decide();
            const key2 = JSON.stringify([listKey, String(args.item?.id), String(args.session?.itemId ?? ""), String(args.session?.listKey ?? "")]);
            const scope = args.context;
            let cache = itemModeCache.get(scope);
            if (!cache) itemModeCache.set(scope, cache = /* @__PURE__ */ new Map());
            let decision = cache.get(key2);
            if (!decision) cache.set(key2, decision = decide());
            return decision;
          }
        }
      }
    };
  }
  return out;
}
function deleteRule(access) {
  if (typeof access === "function") return access;
  const operation = access?.operation;
  if (typeof operation === "function") return operation;
  if (typeof operation?.delete === "function") return operation.delete;
  return void 0;
}
async function deleteAllowed(listKey, list9, args) {
  const rule = deleteRule(list9.access);
  if (!rule) return true;
  try {
    return Boolean(await rule({ session: args.session, context: args.context, listKey, operation: "delete" }));
  } catch {
    return false;
  }
}
function withDeleteAwareUi(lists) {
  const out = {};
  for (const [listKey, list9] of Object.entries(lists)) {
    if (list9.ui?.hideDelete !== void 0 || !deleteRule(list9.access)) {
      out[listKey] = list9;
      continue;
    }
    out[listKey] = {
      ...list9,
      ui: {
        ...list9.ui,
        hideDelete: async (args) => !await deleteAllowed(listKey, list9, args)
      }
    };
  }
  return out;
}
var itemModeCache;
var init_ui_create_access = __esm({
  "features/keystone/ui-create-access.ts"() {
    "use strict";
    itemModeCache = /* @__PURE__ */ new WeakMap();
  }
});

// features/keystone/tenant-scope.ts
function runWithTenantScope(tenantId, work) {
  return tenantStorage.run(tenantId, work);
}
function rethrowKeystonePrismaError(value) {
  const extensions = value?.extensions;
  if (!(value instanceof Error) || extensions?.code !== "KS_PRISMA_ERROR") return value;
  const prisma = extensions.prisma ?? {};
  const message = typeof extensions.debug?.message === "string" ? extensions.debug.message : value.message.replace(/^Prisma error:?\s*/, "");
  throw Object.assign(new Error(message), prisma, { name: prisma.name ?? "PrismaClientError", code: prisma.code, meta: prisma.meta });
}
function throwingClient(tx) {
  return new Proxy(tx, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof property === "string" && rawOperations.has(property) && typeof value === "function") return (...args) => rethrowing(value.apply(target, args));
      if (typeof property === "string" && value && typeof value === "object" && [...modelOperations].some((operation) => typeof value[operation] === "function")) {
        return new Proxy(value, {
          get(delegate, operation, delegateReceiver) {
            const method = Reflect.get(delegate, operation, delegateReceiver);
            if (typeof operation !== "string" || !modelOperations.has(operation) || typeof method !== "function") return method;
            return (...args) => rethrowing(method.apply(delegate, args));
          }
        });
      }
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
}
async function setLocalTenant(tx, tenantId) {
  await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId ?? ""}, true)`;
}
function tenantScopedPrisma(client2) {
  const base = client2;
  const withLocalTenant = async (tenantId, work) => base.$transaction(async (tx) => {
    await setLocalTenant(tx, tenantId);
    return work(tx);
  });
  return new Proxy(base, {
    get(target, property, receiver) {
      if (property === "$transaction") {
        return (work, options) => {
          const tenantId = activeScope();
          const settle = (results) => results.map(rethrowKeystonePrismaError);
          if (Array.isArray(work)) {
            if (tenantId === void 0) return target.$transaction.call(target, work, options).then(settle);
            const setTenant = target.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId ?? ""}, true)`;
            return target.$transaction.call(target, [setTenant, ...work], options).then((results) => settle(results.slice(1)));
          }
          if (tenantId === void 0) return target.$transaction.call(target, (tx) => work(throwingClient(tx)), options);
          return target.$transaction.call(target, async (tx) => {
            await setLocalTenant(tx, tenantId);
            return work(throwingClient(tx));
          }, options);
        };
      }
      if (typeof property === "string" && rawOperations.has(property)) {
        return (...args) => {
          const tenantId = activeScope();
          if (tenantId === void 0) return rethrowing(target[property](...args));
          return withLocalTenant(tenantId, (tx) => rethrowing(tx[property](...args)));
        };
      }
      const value = Reflect.get(target, property, receiver);
      if (typeof property === "string" && value && typeof value === "object" && [...modelOperations].some((operation) => typeof value[operation] === "function")) {
        return new Proxy(value, {
          get(delegate, operation, delegateReceiver) {
            const method = Reflect.get(delegate, operation, delegateReceiver);
            if (typeof operation !== "string" || !modelOperations.has(operation) || typeof method !== "function") return method;
            return (...args) => {
              const tenantId = activeScope();
              if (tenantId === void 0) return rethrowing(method.apply(delegate, args));
              return withLocalTenant(tenantId, (tx) => rethrowing(tx[property][operation](...args)));
            };
          }
        });
      }
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
}
var import_node_async_hooks, import_work_async_storage, shared, tenantStorage, requestTenants, requestStore, activeScope, modelOperations, rawOperations, rethrowing;
var init_tenant_scope = __esm({
  "features/keystone/tenant-scope.ts"() {
    "use strict";
    import_node_async_hooks = require("node:async_hooks");
    import_work_async_storage = require("next/dist/server/app-render/work-async-storage.external");
    shared = globalThis;
    shared.__sportsbookTenantScope ??= { storage: new import_node_async_hooks.AsyncLocalStorage(), requests: /* @__PURE__ */ new WeakMap() };
    tenantStorage = shared.__sportsbookTenantScope.storage;
    requestTenants = shared.__sportsbookTenantScope.requests;
    requestStore = () => {
      try {
        return import_work_async_storage.workAsyncStorage.getStore() ?? void 0;
      } catch {
        return void 0;
      }
    };
    activeScope = () => {
      const explicit = tenantStorage.getStore();
      if (explicit !== void 0) return explicit;
      const store = requestStore();
      return store ? requestTenants.get(store) : void 0;
    };
    modelOperations = /* @__PURE__ */ new Set(["aggregate", "count", "create", "createMany", "delete", "deleteMany", "findFirst", "findFirstOrThrow", "findMany", "findUnique", "findUniqueOrThrow", "groupBy", "update", "updateMany", "upsert"]);
    rawOperations = /* @__PURE__ */ new Set(["$executeRaw", "$executeRawUnsafe", "$queryRaw", "$queryRawUnsafe"]);
    rethrowing = (work) => work && typeof work.then === "function" ? work.then(rethrowKeystonePrismaError) : rethrowKeystonePrismaError(work);
  }
});

// features/keystone/identity-bootstrap.ts
async function bootstrapOperatorIdentity(prisma, userId) {
  if (!userId) return null;
  return runWithTenantScope(null, () => prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.bootstrap_user_id', ${userId}, true)`;
    const rows = await tx.$queryRaw`SELECT tenant, "passwordResetRedeemedAt" FROM "User" WHERE id = ${userId} LIMIT 1`;
    const row = rows[0];
    return row ? { tenantId: row.tenant ?? null, passwordResetRedeemedAt: row.passwordResetRedeemedAt ?? null } : null;
  }));
}
async function operatorUsersExist(prisma) {
  const rows = await prisma.$queryRaw`SELECT operator_users_exist() AS exists`;
  return rows[0]?.exists === true;
}
async function operatorLoginTenant(prisma, email) {
  if (!email) return null;
  const rows = await prisma.$queryRaw`SELECT operator_login_tenant(${email}) AS tenant`;
  return rows[0]?.tenant ?? null;
}
var init_identity_bootstrap = __esm({
  "features/keystone/identity-bootstrap.ts"() {
    "use strict";
    init_tenant_scope();
  }
});

// features/keystone/mutations/redirectToInit.ts
async function redirectToInit(root, args, context) {
  return !await operatorUsersExist(context.prisma);
}
var redirectToInit_default;
var init_redirectToInit = __esm({
  "features/keystone/mutations/redirectToInit.ts"() {
    "use strict";
    init_identity_bootstrap();
    redirectToInit_default = redirectToInit;
  }
});

// features/dashboard/lib/lionbet-brand.ts
function staffTotpUri(email, secret2) {
  const issuer = encodeURIComponent(STAFF_MFA_ISSUER);
  return `otpauth://totp/${issuer}:${encodeURIComponent(email)}?secret=${secret2}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}
var STAFF_MFA_ISSUER;
var init_lionbet_brand = __esm({
  "features/dashboard/lib/lionbet-brand.ts"() {
    "use strict";
    STAFF_MFA_ISSUER = "LionBet Staff";
  }
});

// features/sportsbook/domain/settlement-outcome.ts
function combinationSettlementOutcome(legOutcomes, stakeMinor, payoutMinor) {
  if (payoutMinor === 0n) return "LOSS";
  const distinct = [...new Set(legOutcomes)];
  if (distinct.length === 1) return distinct[0];
  if (payoutMinor > stakeMinor) return "WIN";
  if (payoutMinor === stakeMinor) return "PUSH";
  return "PARTIAL";
}
function displaySettlementOutcome(outcome, stakeMinor, payoutMinor) {
  const stored = String(outcome ?? "");
  if (stored !== "PARTIAL" || payoutMinor === null || payoutMinor === void 0 || stakeMinor === null || stakeMinor === void 0) return stored || "UNKNOWN";
  let paid, stake;
  try {
    paid = BigInt(payoutMinor);
    stake = BigInt(stakeMinor);
  } catch {
    return stored;
  }
  if (paid === 0n) return "LOSS";
  if (paid > stake) return "WIN";
  if (paid === stake) return "PUSH";
  return "PARTIAL";
}
var init_settlement_outcome = __esm({
  "features/sportsbook/domain/settlement-outcome.ts"() {
    "use strict";
  }
});

// features/sportsbook/domain/engine.ts
function potentialReturn(stake, decimalOdds) {
  if (!/^\d+(\.\d+)?$/.test(decimalOdds)) throw new Error("INVALID_ODDS");
  const [whole, fraction = ""] = decimalOdds.split(".");
  const scale = 10n ** BigInt(fraction.length);
  const numerator = BigInt(whole) * scale + BigInt(fraction || "0");
  if (numerator < scale) throw new Error("ODDS_BELOW_ONE");
  return stake * numerator / scale;
}
function evaluateAcceptance(quote, facts) {
  const checks = [
    ["tenant", facts.tenantActive, "TENANT_INACTIVE"],
    ["player", facts.playerActive, "PLAYER_INACTIVE"],
    ["kyc", facts.kycApproved, "KYC_REQUIRED"],
    ["geo", facts.geoApproved, "GEO_REQUIRED"],
    ["selfExclusion", !facts.selfExcluded, "SELF_EXCLUDED"],
    ["responsibleGamingLimit", facts.periodLimit === void 0 || facts.wageredInPeriod + quote.stake <= facts.periodLimit, "LIMIT_EXCEEDED"],
    ["quoteExpiry", facts.now.getTime() < quote.expiresAt.getTime(), "QUOTE_EXPIRED"],
    ["market", facts.marketOpen, "MARKET_CLOSED"],
    ["priceFreshness", facts.now.getTime() - facts.priceReceivedAt.getTime() <= facts.maxPriceAgeMs, "STALE_PRICE"],
    ["funds", facts.available >= quote.stake, "INSUFFICIENT_FUNDS"]
  ];
  const returns = potentialReturn(quote.stake, quote.decimalOdds);
  const liability = returns - quote.stake;
  checks.push(["liability", facts.currentLiability + liability <= facts.maxLiability, "LIABILITY_EXCEEDED"]);
  const gates = checks.map(([gate, passed, code]) => ({ gate, passed, ...passed ? {} : { code } }));
  const rejectionCode = gates.find((g) => !g.passed)?.code;
  return { accepted: !rejectionCode, gates, rejectionCode, potentialReturn: returns, liability, termsHash: evidenceHash(quote) };
}
function settlementAmount(stake, decimalOdds, grade) {
  switch (grade.outcome) {
    case "LOSS":
      return 0n;
    case "PUSH":
    case "VOID":
      return stake;
    case "WIN":
      return potentialReturn(stake, decimalOdds);
    case "DEAD_HEAT": {
      const n = grade.factorNumerator ?? 1n;
      const d = grade.factorDenominator ?? 2n;
      if (n < 0n || d <= 0n || n > d) throw new Error("INVALID_DEAD_HEAT_FACTOR");
      return stake + (potentialReturn(stake, decimalOdds) - stake) * n / d;
    }
  }
}
var import_node_crypto3, canonical, evidenceHash;
var init_engine = __esm({
  "features/sportsbook/domain/engine.ts"() {
    "use strict";
    import_node_crypto3 = require("node:crypto");
    canonical = (value) => {
      if (typeof value === "bigint") return `"${value}"`;
      if (value instanceof Date) return JSON.stringify(value.toISOString());
      if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
      if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
      return JSON.stringify(value);
    };
    evidenceHash = (value) => (0, import_node_crypto3.createHash)("sha256").update(canonical(value)).digest("hex");
  }
});

// features/sportsbook/domain/ledger.ts
function validateJournal(journal) {
  if (!journal.idempotencyKey || journal.entries.length < 2) throw new Error("INVALID_JOURNAL");
  const currencies = new Set(journal.entries.map((e) => e.currency));
  if (currencies.size !== 1) throw new Error("CROSS_CURRENCY_JOURNAL");
  if (journal.entries.some((e) => e.amount <= 0n)) throw new Error("NON_POSITIVE_ENTRY");
  const debit = journal.entries.filter((e) => e.side === "DEBIT").reduce((n, e) => n + e.amount, 0n);
  const credit = journal.entries.filter((e) => e.side === "CREDIT").reduce((n, e) => n + e.amount, 0n);
  if (debit !== credit) throw new Error("UNBALANCED_JOURNAL");
}
function settlementJournal(input) {
  const { stake, payout, currency } = input;
  const entries = [{ accountId: input.pendingAccountId, currency, side: "DEBIT", amount: stake }];
  if (payout === 0n) entries.push({ accountId: input.revenueAccountId, currency, side: "CREDIT", amount: stake });
  else {
    if (payout > stake) entries.push({ accountId: input.winningsExpenseAccountId, currency, side: "DEBIT", amount: payout - stake });
    if (payout < stake) entries.push({ accountId: input.revenueAccountId, currency, side: "CREDIT", amount: stake - payout });
    entries.push({ accountId: input.cashAccountId, currency, side: "CREDIT", amount: payout });
  }
  const journal = { idempotencyKey: input.idempotencyKey, type: "WAGER_SETTLEMENT", entries };
  validateJournal(journal);
  return journal;
}
function reverseJournal(original, idempotencyKey) {
  const reversal = { idempotencyKey, type: `REVERSAL_${original.type}`, reversalOf: original.idempotencyKey, entries: original.entries.map((e) => ({ ...e, side: e.side === "DEBIT" ? "CREDIT" : "DEBIT" })) };
  validateJournal(reversal);
  return reversal;
}
var init_ledger = __esm({
  "features/sportsbook/domain/ledger.ts"() {
    "use strict";
  }
});

// features/sportsbook/domain/combination.ts
function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}
function rational(numerator, denominator) {
  if (denominator <= 0n) throw new Error("INVALID_DENOMINATOR");
  const divisor = gcd(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}
function multiply(a, b) {
  return rational(a.numerator * b.numerator, a.denominator * b.denominator);
}
function add(a, b) {
  return rational(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator);
}
function subtract(a, b) {
  return add(a, rational(-b.numerator, b.denominator));
}
function parseExactDecimal(value) {
  if (!/^\d+(\.\d{1,9})?$/.test(value)) throw new Error("INVALID_ODDS");
  const [whole, fraction = ""] = value.split(".");
  const denominator = 10n ** BigInt(fraction.length);
  const result = rational(BigInt(whole) * denominator + BigInt(fraction || "0"), denominator);
  if (result.numerator < result.denominator) throw new Error("ODDS_BELOW_ONE");
  return result;
}
function rationalToDecimal(value, scale = 6) {
  const factor = 10n ** BigInt(scale);
  const scaled = value.numerator * factor / value.denominator;
  const whole = scaled / factor;
  const fraction = String(scaled % factor).padStart(scale, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}
function combinationGradeMultiplier(decimalOdds, outcome, factorNumerator = 1n, factorDenominator = 2n) {
  const odds = parseExactDecimal(decimalOdds);
  if (outcome === "LOSS") return rational(0n, 1n);
  if (outcome === "PUSH" || outcome === "VOID") return rational(1n, 1n);
  if (outcome === "WIN") return odds;
  if (factorNumerator < 0n || factorDenominator <= 0n || factorNumerator > factorDenominator) throw new Error("INVALID_DEAD_HEAT_FACTOR");
  return add(rational(1n, 1n), multiply(subtract(odds, rational(1n, 1n)), rational(factorNumerator, factorDenominator)));
}
function remainingAcceptedReturn(acceptedReturnMinor, acceptedStakeMinor, remainingStakeMinor) {
  return acceptedStakeMinor > 0n ? acceptedReturnMinor * remainingStakeMinor / acceptedStakeMinor : 0n;
}
function settleCombinationPart(input) {
  const multiplier = input.legs.reduce((current, leg) => multiply(current, combinationGradeMultiplier(leg.decimalOdds, leg.outcome, leg.factorNumerator, leg.factorDenominator)), rational(1n, 1n));
  const allWin = input.legs.length > 0 && input.legs.every((leg) => leg.outcome === "WIN");
  const gross = allWin && input.acceptedPotentialReturnMinor !== void 0 ? input.acceptedPotentialReturnMinor : input.stakeMinor * multiplier.numerator / multiplier.denominator;
  const payoutMinor = input.stakeReturned === false ? gross > input.stakeMinor ? gross - input.stakeMinor : 0n : gross;
  return { payoutMinor, multiplier: rationalToDecimal(multiplier), inputHash: evidenceHash({ stakeMinor: input.stakeMinor, legs: input.legs, stakeReturned: input.stakeReturned ?? true }) };
}
var init_combination = __esm({
  "features/sportsbook/domain/combination.ts"() {
    "use strict";
    init_engine();
  }
});

// features/sportsbook/domain/lionbet-onboarding-defaults.ts
function lionbetDefaultHouseRules(currencyExponent) {
  return {
    structures: [...LIONBET_WAGER_STRUCTURES],
    cashOut: false,
    deadHeat: true,
    push: true,
    void: true,
    partialAcceptance: false,
    taxPolicy: "NONE",
    currencyExponent: Number(currencyExponent)
  };
}
var LIONBET_DEFAULT_LOCALE, LIONBET_WAGER_STRUCTURES, LIONBET_HOUSE_RULES_CONFIG, LIONBET_ONBOARDING_FEATURE_FLAGS;
var init_lionbet_onboarding_defaults = __esm({
  "features/sportsbook/domain/lionbet-onboarding-defaults.ts"() {
    "use strict";
    LIONBET_DEFAULT_LOCALE = "en-GB";
    LIONBET_WAGER_STRUCTURES = ["STRAIGHT", "PARLAY", "EACH_WAY"];
    LIONBET_HOUSE_RULES_CONFIG = Object.freeze({
      straightFixedOdds: true,
      inPlay: true,
      parlay: true,
      system: false,
      roundRobin: false,
      teaser: false,
      eachWay: true,
      cashOut: false,
      partialAcceptance: false
    });
    LIONBET_ONBOARDING_FEATURE_FLAGS = [
      { key: "wagering.full-structures", description: "Accumulator and each-way wagers", enabled: true },
      { key: "wagering.cashout", description: "Customer cash-out offers (off until price-based valuation is built)", enabled: false },
      { key: "wagering.promotions", description: "Restricted-value promotions", enabled: true }
    ];
  }
});

// features/sportsbook/domain/onboarding.ts
function buildOnboardingFixture(input) {
  if (!/^[a-z0-9-]+$/.test(input.slug) || !/^[A-Z]{3}$/.test(input.currency) || input.currencyExponent < 0 || input.currencyExponent > 6) throw new Error("INVALID_ONBOARDING_INPUT");
  const seed = `sportsbook:${input.slug}:v1`;
  const id = (kind) => `${kind}_${evidenceHash(`${seed}:${kind}`).slice(0, 20)}`;
  return { version: "1", fixtureHash: evidenceHash(input), tenant: { id: id("tenant"), name: input.operatorName, slug: input.slug, status: "ACTIVE", defaultTimezone: input.timezone }, brand: { id: id("brand"), name: input.brandName, domain: input.domain, defaultLocale: "en", status: "ACTIVE" }, jurisdiction: { id: id("jurisdiction"), code: input.jurisdictionCode, status: "PENDING" }, currency: { code: input.currency, exponent: input.currencyExponent }, providers: ["sports", "results", "kyc", "aml", "geo", "payments", "messaging", "analytics", "tax", "reporting", "integrity", "affiliates", "pam"].map((kind) => ({ id: id(`provider-${kind}`), kind, adapterId: `house-${kind}`, certificationStatus: "INTERNAL" })), starterCatalog: { sport: { id: id("sport"), key: "football", name: "Football" }, competition: { id: id("competition"), key: "premier-league", name: "Premier League" } }, externalGates: ["licence approval", "jurisdiction policy approval", "provider certification", "finance chart approval"] };
}
function preparePromotionProgress(progress, fixtureHash) {
  const completeEvidenceHash = evidenceHash({ fixtureHash, stage: "PROMOTIONS" });
  const pendingEvidenceHash = evidenceHash({ fixtureHash, stage: "PROMOTIONS", provisioning: "PENDING" });
  if (!progress) return { kind: "CREATE", evidenceHash: pendingEvidenceHash };
  if (progress.status === "PENDING" && progress.evidenceHash === pendingEvidenceHash) return { kind: "KEEP_PENDING" };
  if (progress.status === "COMPLETE" && progress.evidenceHash === completeEvidenceHash) {
    return { kind: "RESET_PENDING", previousEvidenceHash: completeEvidenceHash, evidenceHash: pendingEvidenceHash };
  }
  throw new Error("ONBOARDING_PROMOTIONS_PROGRESS_CONFLICT");
}
async function ensurePromotionsThenComplete(ensurePromotions, completeProgress) {
  await ensurePromotions();
  await completeProgress();
}
var init_onboarding = __esm({
  "features/sportsbook/domain/onboarding.ts"() {
    "use strict";
    init_engine();
  }
});

// features/sportsbook/domain/trading-eligibility.ts
function isEventTradingEligible(status3) {
  return status3 === "SCHEDULED" || status3 === "LIVE";
}
function assertEventTradingTransition(currentStatus, nextStatus) {
  if (isEventTradingEligible(nextStatus) && !isEventTradingEligible(currentStatus)) {
    throw new Error("TRADING_REOPENING_REQUIRES_REVIEWED_POLICY");
  }
}
function assertMarketOpenAllowed(marketStatus, eventStatus) {
  if (!isEventTradingEligible(eventStatus)) throw new Error("PARENT_EVENT_NOT_TRADING_ELIGIBLE");
  if (marketStatus !== "OPEN") throw new Error("MARKET_REOPENING_REQUIRES_REVIEWED_POLICY");
}
function assertEventAllowsNewMarket(eventStatus) {
  if (!isEventTradingEligible(eventStatus)) throw new Error("PARENT_EVENT_NOT_TRADING_ELIGIBLE");
}
function assertMarketFirstOpenAllowed(input) {
  if (!isEventTradingEligible(input.eventStatus)) throw new Error("PARENT_EVENT_NOT_TRADING_ELIGIBLE");
  if (!input.createdAwaitingPrices || input.everOpened) throw new Error("MARKET_REOPENING_REQUIRES_REVIEWED_POLICY");
  if (input.selections === 0 || input.unpricedSelections > 0) throw new Error("MARKET_NOT_FULLY_PRICED");
}
function isEventAcceptingBets(event, now = /* @__PURE__ */ new Date()) {
  if (event.status === "LIVE") return true;
  if (event.status !== "SCHEDULED" || !event.startAt) return false;
  return new Date(event.startAt).getTime() > now.getTime();
}
function maxPriceAgeMs(live) {
  const value = Number(live ? process.env.MAX_PRICE_AGE_MS ?? 3e4 : process.env.MAX_PREMATCH_PRICE_AGE_MS ?? 864e5);
  return Number.isFinite(value) && value > 0 ? value : live ? 3e4 : 864e5;
}
function isLivePricing(eventStatus, tradingMode) {
  return eventStatus === "LIVE" || tradingMode === "LIVE";
}
function assertTransition(map, kind, from, to) {
  if (from === to) return;
  if (!map[String(from)]?.includes(String(to))) throw new Error(`${kind}_TRANSITION_NOT_ALLOWED:${String(from)}->${String(to)}`);
}
var AWAITING_PRICES, EVENT_TRANSITIONS, MARKET_TRANSITIONS, SUPPORT_CASE_TRANSITIONS, assertEventTransition, assertMarketTransition, assertSupportCaseTransition;
var init_trading_eligibility = __esm({
  "features/sportsbook/domain/trading-eligibility.ts"() {
    "use strict";
    AWAITING_PRICES = "AWAITING_PRICES";
    EVENT_TRANSITIONS = {
      SCHEDULED: ["LIVE", "SUSPENDED", "ENDED", "CANCELLED"],
      LIVE: ["SUSPENDED", "ENDED", "CANCELLED"],
      SUSPENDED: ["ENDED", "CANCELLED"],
      ENDED: [],
      CANCELLED: []
    };
    MARKET_TRANSITIONS = {
      OPEN: ["SUSPENDED", "CLOSED", "GRADED"],
      SUSPENDED: ["OPEN", "CLOSED", "GRADED"],
      CLOSED: ["GRADED"],
      GRADED: []
    };
    SUPPORT_CASE_TRANSITIONS = {
      OPEN: ["TRIAGED", "WAITING_CUSTOMER", "WAITING_OPERATOR", "RESOLVED", "CLOSED"],
      TRIAGED: ["WAITING_CUSTOMER", "WAITING_OPERATOR", "RESOLVED", "CLOSED"],
      WAITING_CUSTOMER: ["TRIAGED", "WAITING_OPERATOR", "RESOLVED", "CLOSED"],
      WAITING_OPERATOR: ["TRIAGED", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"],
      RESOLVED: ["TRIAGED", "WAITING_OPERATOR", "CLOSED"],
      CLOSED: []
    };
    assertEventTransition = (from, to) => assertTransition(EVENT_TRANSITIONS, "EVENT", from, to);
    assertMarketTransition = (from, to) => assertTransition(MARKET_TRANSITIONS, "MARKET", from, to);
    assertSupportCaseTransition = (from, to) => assertTransition(SUPPORT_CASE_TRANSITIONS, "SUPPORT_CASE", from, to);
  }
});

// features/platform/onboarding/lib/seed.json
var seed_default;
var init_seed = __esm({
  "features/platform/onboarding/lib/seed.json"() {
    seed_default = {
      version: 2,
      operator: {
        slug: "northline",
        operatorName: "Northline Gaming",
        brandName: "Northline Sports",
        domain: "sportsbook.openship.org",
        currency: "USD",
        currencyExponent: 2,
        jurisdictionCode: "US-NJ",
        timezone: "America/New_York"
      },
      dependencyOrder: [
        "OPERATOR",
        "BRAND",
        "POLICY",
        "PROVIDERS",
        "CATALOG",
        "LICENSING",
        "CERTIFICATION"
      ],
      externalGates: ["LICENSING", "CERTIFICATION"],
      catalog: {
        region: { key: "north-america", name: "North America", countryCodes: ["US", "CA"] },
        sports: [
          {
            key: "football",
            name: "American football",
            competitions: [
              {
                key: "northern-gridiron-conference",
                name: "Northern Gridiron Conference",
                season: { key: "ngc-2026", name: "2026 Regular Season" },
                events: [
                  {
                    key: "ngc-halifax-portland",
                    name: "Halifax Ironclads v Portland Pioneers",
                    startsInDays: 2,
                    startTimeUtc: "17:00",
                    markets: [
                      { definition: "moneyline", name: "Moneyline", selections: [{ key: "home", label: "Halifax Ironclads", odds: "1.65" }, { key: "away", label: "Portland Pioneers", odds: "2.30" }] },
                      { definition: "spread", name: "Point spread", line: "3.5", selections: [{ key: "home", label: "Halifax Ironclads -3.5", odds: "1.91" }, { key: "away", label: "Portland Pioneers +3.5", odds: "1.91" }] },
                      { definition: "total", name: "Total points", line: "44.5", selections: [{ key: "over", label: "Over 44.5", odds: "1.87" }, { key: "under", label: "Under 44.5", odds: "1.95" }] }
                    ]
                  },
                  {
                    key: "ngc-duluth-erie",
                    name: "Duluth Lumberjacks v Erie Mariners",
                    startsInDays: 2,
                    startTimeUtc: "20:25",
                    markets: [
                      { definition: "moneyline", name: "Moneyline", selections: [{ key: "home", label: "Duluth Lumberjacks", odds: "2.05" }, { key: "away", label: "Erie Mariners", odds: "1.80" }] },
                      { definition: "spread", name: "Point spread", line: "1.5", selections: [{ key: "home", label: "Duluth Lumberjacks +1.5", odds: "1.91" }, { key: "away", label: "Erie Mariners -1.5", odds: "1.91" }] },
                      { definition: "total", name: "Total points", line: "41.5", selections: [{ key: "over", label: "Over 41.5", odds: "1.91" }, { key: "under", label: "Under 41.5", odds: "1.91" }] }
                    ]
                  },
                  {
                    key: "ngc-kingston-bangor",
                    name: "Kingston Stags v Bangor Blizzard",
                    startsInDays: 3,
                    startTimeUtc: "00:20",
                    markets: [
                      { definition: "moneyline", name: "Moneyline", selections: [{ key: "home", label: "Kingston Stags", odds: "1.40" }, { key: "away", label: "Bangor Blizzard", odds: "3.00" }] },
                      { definition: "spread", name: "Point spread", line: "7.5", selections: [{ key: "home", label: "Kingston Stags -7.5", odds: "1.95" }, { key: "away", label: "Bangor Blizzard +7.5", odds: "1.87" }] }
                    ]
                  }
                ]
              }
            ]
          },
          {
            key: "soccer",
            name: "Football",
            competitions: [
              {
                key: "harbor-league",
                name: "Harbor League",
                season: { key: "harbor-2026", name: "2026 Season" },
                events: [
                  {
                    key: "harbor-kingsport-ashford",
                    name: "Kingsport Rovers v Ashford Athletic",
                    startsInDays: 1,
                    startTimeUtc: "19:00",
                    markets: [
                      { definition: "match-result", name: "Match result", selections: [{ key: "home", label: "Kingsport Rovers", odds: "2.10" }, { key: "draw", label: "Draw", odds: "3.40" }, { key: "away", label: "Ashford Athletic", odds: "3.50" }] },
                      { definition: "total", name: "Total goals", line: "2.5", selections: [{ key: "over", label: "Over 2.5", odds: "1.95" }, { key: "under", label: "Under 2.5", odds: "1.85" }] }
                    ]
                  },
                  {
                    key: "harbor-millbrook-westhaven",
                    name: "Millbrook City v Westhaven United",
                    startsInDays: 3,
                    startTimeUtc: "15:00",
                    markets: [
                      { definition: "match-result", name: "Match result", selections: [{ key: "home", label: "Millbrook City", odds: "1.75" }, { key: "draw", label: "Draw", odds: "3.80" }, { key: "away", label: "Westhaven United", odds: "4.50" }] },
                      { definition: "total", name: "Total goals", line: "2.5", selections: [{ key: "over", label: "Over 2.5", odds: "1.80" }, { key: "under", label: "Under 2.5", odds: "2.00" }] }
                    ]
                  },
                  {
                    key: "harbor-redcliff-portalder",
                    name: "Redcliff Town v Port Alder FC",
                    startsInDays: 4,
                    startTimeUtc: "18:30",
                    markets: [
                      { definition: "match-result", name: "Match result", selections: [{ key: "home", label: "Redcliff Town", odds: "2.75" }, { key: "draw", label: "Draw", odds: "3.20" }, { key: "away", label: "Port Alder FC", odds: "2.60" }] },
                      { definition: "total", name: "Total goals", line: "2.5", selections: [{ key: "over", label: "Over 2.5", odds: "2.05" }, { key: "under", label: "Under 2.5", odds: "1.75" }] }
                    ]
                  }
                ]
              }
            ]
          },
          {
            key: "basketball",
            name: "Basketball",
            competitions: [
              {
                key: "coastal-basketball-association",
                name: "Coastal Basketball Association",
                season: { key: "cba-2026", name: "2026\u201327 Season" },
                events: [
                  {
                    key: "cba-bayview-granite",
                    name: "Bayview Hawks v Granite Peaks",
                    startsInDays: 1,
                    startTimeUtc: "23:30",
                    markets: [
                      { definition: "moneyline", name: "Moneyline", selections: [{ key: "home", label: "Bayview Hawks", odds: "1.55" }, { key: "away", label: "Granite Peaks", odds: "2.50" }] },
                      { definition: "spread", name: "Point spread", line: "5.5", selections: [{ key: "home", label: "Bayview Hawks -5.5", odds: "1.91" }, { key: "away", label: "Granite Peaks +5.5", odds: "1.91" }] },
                      { definition: "total", name: "Total points", line: "221.5", selections: [{ key: "over", label: "Over 221.5", odds: "1.91" }, { key: "under", label: "Under 221.5", odds: "1.91" }] }
                    ]
                  },
                  {
                    key: "cba-riverside-summit",
                    name: "Riverside Comets v Summit Falcons",
                    startsInDays: 2,
                    startTimeUtc: "00:00",
                    markets: [
                      { definition: "moneyline", name: "Moneyline", selections: [{ key: "home", label: "Riverside Comets", odds: "1.95" }, { key: "away", label: "Summit Falcons", odds: "1.87" }] },
                      { definition: "spread", name: "Point spread", line: "1.5", selections: [{ key: "home", label: "Riverside Comets +1.5", odds: "1.91" }, { key: "away", label: "Summit Falcons -1.5", odds: "1.91" }] },
                      { definition: "total", name: "Total points", line: "214.5", selections: [{ key: "over", label: "Over 214.5", odds: "1.87" }, { key: "under", label: "Under 214.5", odds: "1.95" }] }
                    ]
                  },
                  {
                    key: "cba-harborview-mesa",
                    name: "Harborview Tides v Mesa Coyotes",
                    startsInDays: 4,
                    startTimeUtc: "02:00",
                    markets: [
                      { definition: "moneyline", name: "Moneyline", selections: [{ key: "home", label: "Harborview Tides", odds: "2.40" }, { key: "away", label: "Mesa Coyotes", odds: "1.60" }] },
                      { definition: "total", name: "Total points", line: "226.5", selections: [{ key: "over", label: "Over 226.5", odds: "1.91" }, { key: "under", label: "Under 226.5", odds: "1.91" }] }
                    ]
                  }
                ]
              }
            ]
          },
          {
            key: "tennis",
            name: "Tennis",
            competitions: [
              {
                key: "lakeside-open",
                name: "Lakeside Open",
                season: { key: "lakeside-2026", name: "2026 Tournament" },
                events: [
                  {
                    key: "lakeside-moreau-lindqvist",
                    name: "Elias Moreau v Kasper Lindqvist",
                    startsInDays: 1,
                    startTimeUtc: "16:00",
                    markets: [
                      { definition: "moneyline", name: "Match winner", selections: [{ key: "home", label: "Elias Moreau", odds: "1.72" }, { key: "away", label: "Kasper Lindqvist", odds: "2.10" }] }
                    ]
                  },
                  {
                    key: "lakeside-varga-aalto",
                    name: "Tomas Varga v Henrik Aalto",
                    startsInDays: 1,
                    startTimeUtc: "18:00",
                    markets: [
                      { definition: "moneyline", name: "Match winner", selections: [{ key: "home", label: "Tomas Varga", odds: "2.35" }, { key: "away", label: "Henrik Aalto", odds: "1.58" }] }
                    ]
                  },
                  {
                    key: "lakeside-okafor-brandt",
                    name: "Nia Okafor v Lena Brandt",
                    startsInDays: 2,
                    startTimeUtc: "15:30",
                    markets: [
                      { definition: "moneyline", name: "Match winner", selections: [{ key: "home", label: "Nia Okafor", odds: "1.48" }, { key: "away", label: "Lena Brandt", odds: "2.65" }] }
                    ]
                  }
                ]
              }
            ]
          }
        ]
      }
    };
  }
});

// features/keystone/mutations/onboarding-catalog.ts
function assertOnboardingCatalog() {
  for (const sport of onboardingCatalog.sports) for (const competition of sport.competitions) for (const event of competition.events) {
    if (!/^[a-z0-9-]+$/.test(event.key) || !/^\d{2}:\d{2}$/.test(event.startTimeUtc) || !(event.startsInDays >= 1)) throw new Error("INVALID_ONBOARDING_CATALOG");
    for (const market of event.markets) {
      if (market.selections.length < 2 || new Set(market.selections.map((selection) => selection.key)).size !== market.selections.length) throw new Error("INVALID_ONBOARDING_CATALOG");
      if (market.selections.some((selection) => !ODDS.test(selection.odds) || Number(selection.odds) <= 1)) throw new Error("INVALID_ONBOARDING_CATALOG");
    }
  }
}
async function ensureOnboardingCatalogRoots(tx, tenantId, timezone) {
  const { region: seedRegion, sports } = onboardingCatalog;
  const region = await tx.region.findFirst({ where: { tenantId, key: seedRegion.key } }) ?? await tx.region.create({ data: { tenantId, key: seedRegion.key, name: seedRegion.name, countryCodes: seedRegion.countryCodes, status: "ACTIVE" } });
  for (const seedSport of sports) {
    const sport = await tx.sport.findFirst({ where: { tenantId, key: seedSport.key } }) ?? await tx.sport.create({ data: { tenantId, key: seedSport.key, name: seedSport.name, active: true } });
    for (const seedCompetition of seedSport.competitions) {
      const competition = await tx.competition.findFirst({ where: { tenantId, key: seedCompetition.key } }) ?? await tx.competition.create({ data: { tenantId, sportId: sport.id, regionId: region.id, key: seedCompetition.key, name: seedCompetition.name, timezone, status: "ACTIVE" } });
      if (!await tx.season.findFirst({ where: { tenantId, competitionId: competition.id, key: seedCompetition.season.key } })) {
        await tx.season.create({ data: { tenantId, competitionId: competition.id, key: seedCompetition.season.key, name: seedCompetition.season.name, startsAt: new Date(Date.now() - 30 * 864e5), endsAt: new Date(Date.now() + 180 * 864e5), status: "ACTIVE" } });
      }
    }
  }
}
function eventStart(event) {
  const [hours, minutes] = event.startTimeUtc.split(":").map(Number);
  const start = /* @__PURE__ */ new Date();
  start.setUTCDate(start.getUTCDate() + event.startsInDays);
  start.setUTCHours(hours, minutes, 0, 0);
  return start;
}
async function ensureOnboardingCatalogEvents(prisma, tenantId, actorId, appendAudit2) {
  let created = 0;
  for (const seedSport of onboardingCatalog.sports) for (const seedCompetition of seedSport.competitions) for (const seedEvent of seedCompetition.events) {
    const externalKey = `onboarding:${seedEvent.key}`;
    const made = await prisma.$transaction(async (tx) => {
      if (await tx.event.findFirst({ where: { tenantId, externalKey }, select: { id: true } })) return false;
      const actor = await tx.user.findUnique({ where: { id: actorId }, include: { role: true } });
      if (!actor?.role?.canManageOnboarding || actor.tenantId !== tenantId) throw new Error("Not found");
      await writeSeedEvent(tx, { tenantId, actorId, seedCompetition, seedEvent, externalKey, startAt: eventStart(seedEvent), canOpen: actor.role.canTrade === true, source: "OPERATOR", reason: "Opening prices set during onboarding", auditReason: "OPERATOR_ONBOARDING" }, appendAudit2);
      return true;
    });
    if (made) created++;
  }
  return created;
}
async function writeSeedEvent(tx, input, appendAudit2) {
  const { tenantId, actorId, seedCompetition, seedEvent, externalKey, canOpen } = input;
  const competition = await tx.competition.findFirst({ where: { tenantId, key: seedCompetition.key } });
  const season = competition ? await tx.season.findFirst({ where: { tenantId, competitionId: competition.id, key: seedCompetition.season.key } }) : null;
  const provider = await tx.providerConnection.findFirst({ where: { tenantId, adapterId: "house-sports", certificationStatus: "INTERNAL", status: "ACTIVE" } });
  if (!competition || !provider) throw new Error("ONBOARDING_CATALOG_ROOTS_MISSING");
  const now = /* @__PURE__ */ new Date();
  const event = await tx.event.create({ data: { tenantId, competitionId: competition.id, seasonId: season?.id ?? null, externalKey, name: seedEvent.name, startAt: input.startAt, status: "SCHEDULED", version: 1 } });
  const marketIds = [];
  for (const seedMarket of seedEvent.markets) {
    const definition = await tx.marketDefinition.findFirst({ where: { tenantId, key: seedMarket.definition, status: "ACTIVE" }, orderBy: { version: "desc" } });
    if (!definition) throw new Error("MARKET_DEFINITION_NOT_ACTIVE");
    const line = seedMarket.line ?? "";
    const market = await tx.market.create({ data: { tenantId, eventId: event.id, definitionId: definition.id, definitionKey: definition.key, parameters: line ? { name: seedMarket.name, line } : { name: seedMarket.name }, line, tradingMode: "PREMATCH", cashOutEnabled: true, status: "SUSPENDED", version: 1 } });
    await tx.tradingStatusChange.create({ data: { tenantId, scopeType: "MARKET", scopeId: market.id, fromStatus: AWAITING_PRICES, toStatus: "SUSPENDED", reason: "Awaiting prices", source: "CATALOG", actorId, effectiveAt: now } });
    for (const seedSelection of seedMarket.selections) {
      const selection = await tx.selection.create({ data: { tenantId, marketId: market.id, key: seedSelection.key, label: seedSelection.label, status: "OPEN" } });
      const payload = { source: "ONBOARDING_SEED", marketId: market.id, selectionId: selection.id, decimalOdds: seedSelection.odds, line, sequence: "1", actorId };
      const envelope = await tx.rawEnvelope.create({ data: { tenantId, providerConnectionId: provider.id, direction: "INBOUND", externalId: `onboarding:${(0, import_node_crypto4.randomUUID)()}`, schemaVersion: "house.v1", payload, payloadHash: evidenceHash(payload), receivedAt: now } });
      await tx.priceSnapshot.create({ data: { tenantId, selectionId: selection.id, providerConnectionId: provider.id, decimalOdds: seedSelection.odds, line, sequence: "1", effectiveAt: now, receivedAt: now, rawEnvelopeId: envelope.id, status: "OPEN" } });
    }
    if (canOpen) {
      assertMarketFirstOpenAllowed({ eventStatus: event.status, createdAwaitingPrices: true, everOpened: false, unpricedSelections: 0, selections: seedMarket.selections.length });
      const opened = await tx.market.updateMany({ where: { id: market.id, tenantId, status: "SUSPENDED", version: 1 }, data: { status: "OPEN", version: 2 } });
      if (opened.count !== 1) throw new Error("STALE_MARKET_STATE");
      await tx.tradingStatusChange.create({ data: { tenantId, scopeType: "MARKET", scopeId: market.id, fromStatus: "SUSPENDED", toStatus: "OPEN", reason: input.reason, source: input.source, actorId, effectiveAt: now } });
    }
    marketIds.push(market.id);
  }
  await appendAudit2(tx, tenantId, actorId, "catalog.event_created", "Event", event.id, input.auditReason, { competitionId: competition.id, externalKey, marketIds, opened: canOpen });
  return event;
}
var import_node_crypto4, onboardingCatalog, ODDS;
var init_onboarding_catalog = __esm({
  "features/keystone/mutations/onboarding-catalog.ts"() {
    "use strict";
    import_node_crypto4 = require("node:crypto");
    init_seed();
    init_engine();
    init_trading_eligibility();
    onboardingCatalog = seed_default.catalog;
    ODDS = /^\d{1,4}(\.\d{1,4})?$/;
  }
});

// features/sportsbook/api/operator-policy.ts
var init_operator_policy = __esm({
  "features/sportsbook/api/operator-policy.ts"() {
    "use strict";
  }
});

// features/keystone/lib/constraint-errors.ts
var init_constraint_errors = __esm({
  "features/keystone/lib/constraint-errors.ts"() {
    "use strict";
  }
});

// features/sportsbook/customer/errors.ts
var CustomerError;
var init_errors = __esm({
  "features/sportsbook/customer/errors.ts"() {
    "use strict";
    init_operator_policy();
    init_constraint_errors();
    CustomerError = class extends Error {
      constructor(code, status3, details) {
        super(code);
        this.code = code;
        this.status = status3;
        this.details = details;
        this.name = "CustomerError";
      }
    };
  }
});

// features/sportsbook/customer/currency.ts
async function resolveTenantCurrency(prisma, tenantId, operation) {
  const rows = await prisma.tenantCurrency.findMany({ where: { tenantId, status: "ACTIVE" }, include: { currency: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 100 });
  const usable = rows.filter((row) => row.currency?.status === "ACTIVE" && typeof row.currency.code === "string" && row.currency.code.length > 0 && Number.isInteger(row.currency.exponent) && row.currency.exponent >= 0 && row.currency.exponent <= 6);
  const defaults = usable.filter((row) => row.defaultForBrand);
  if (defaults.length > 1) throw new CustomerError("CURRENCY_CONFIGURATION_AMBIGUOUS", 409);
  const selected = defaults[0] ?? (usable.length === 1 ? usable[0] : null);
  if (!selected) throw new CustomerError(usable.length > 1 ? "CURRENCY_CONFIGURATION_AMBIGUOUS" : "CURRENCY_UNAVAILABLE", 409);
  if (operation) {
    const enabled = operation === "DEPOSIT" ? selected.depositsEnabled : operation === "WITHDRAWAL" ? selected.withdrawalsEnabled : selected.wageringEnabled;
    if (!enabled) throw new CustomerError(`${operation}_CURRENCY_DISABLED`, 409);
  }
  return { code: selected.currency.code, exponent: selected.currency.exponent, depositsEnabled: Boolean(selected.depositsEnabled), withdrawalsEnabled: Boolean(selected.withdrawalsEnabled), wageringEnabled: Boolean(selected.wageringEnabled) };
}
var init_currency = __esm({
  "features/sportsbook/customer/currency.ts"() {
    "use strict";
    init_errors();
  }
});

// features/sportsbook/domain/references.ts
function tail(id, length = 8) {
  return id.replace(/[^a-z0-9]/gi, "").slice(-length).toUpperCase();
}
function betReference(wagerId) {
  return wagerId ? `BET-${tail(wagerId)}` : "\u2014";
}
function accountNumber(playerId) {
  return playerId ? `ACC-${tail(playerId)}` : "\u2014";
}
var init_references = __esm({
  "features/sportsbook/domain/references.ts"() {
    "use strict";
  }
});

// features/sportsbook/customer/auth.ts
function validatedSession(session, now, servicing = false) {
  if (!session?.tenant || !session.player || !session.tenantId || !session.playerId || session.tenantId !== session.tenant.id || session.playerId !== session.player.id || session.player.tenantId !== session.tenantId || session.revokedAt || !(session.expiresAt instanceof Date) || !Number.isFinite(session.expiresAt.getTime()) || session.expiresAt <= now || (servicing ? !SERVICING_STATUSES.has(session.tenant.status ?? "") : session.tenant.status !== "ACTIVE") || (servicing ? !SERVICING_STATUSES.has(session.player.status ?? "") : session.player.status !== "ACTIVE")) throw new CustomerError("AUTHENTICATION_REQUIRED", 401);
  return { ...session, tenant: session.tenant, player: session.player };
}
async function assertCurrentCustomerActor(prisma, actor, lock = false, now = /* @__PURE__ */ new Date(), servicing = false) {
  if (!actor.sessionId || !actor.tenantId || !actor.playerId) throw new CustomerError("AUTHENTICATION_REQUIRED", 401);
  if (lock) {
    await prisma.$queryRaw`SELECT set_config('app.tenant_id', ${actor.tenantId}, true)`;
    await prisma.$queryRaw`SELECT id FROM "Tenant" WHERE id = ${actor.tenantId} FOR SHARE`;
    await prisma.$queryRaw`SELECT id FROM "Player" WHERE id = ${actor.playerId} AND tenant = ${actor.tenantId} FOR SHARE`;
    await prisma.$queryRaw`SELECT id FROM "CustomerSession" WHERE id = ${actor.sessionId} AND tenant = ${actor.tenantId} AND player = ${actor.playerId} FOR SHARE`;
  }
  const session = validatedSession(await prisma.customerSession.findUnique({ where: { id: actor.sessionId }, include: { tenant: true, player: true } }), now, servicing);
  if (session.id !== actor.sessionId || session.tenantId !== actor.tenantId || session.playerId !== actor.playerId || actor.assuranceLevel && actor.assuranceLevel !== (session.assuranceLevel ?? "GUEST")) {
    throw new CustomerError("AUTHENTICATION_REQUIRED", 401);
  }
  const currency = await resolveTenantCurrency(prisma, session.tenant.id);
  if (actor.currency && currency.code !== actor.currency) throw new CustomerError("CUSTOMER_CURRENCY_CHANGED", 409);
}
var import_node_crypto5, CUSTOMER_SESSION_MAX_AGE_SECONDS, SERVICING_STATUSES;
var init_auth = __esm({
  "features/sportsbook/customer/auth.ts"() {
    "use strict";
    import_node_crypto5 = require("node:crypto");
    init_errors();
    init_currency();
    init_identity_bootstrap();
    init_tenant_scope();
    init_operator_policy();
    init_references();
    CUSTOMER_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
    SERVICING_STATUSES = /* @__PURE__ */ new Set(["ACTIVE", "SUSPENDED", "CLOSED"]);
  }
});

// features/sportsbook/customer/audit.ts
var init_audit = __esm({
  "features/sportsbook/customer/audit.ts"() {
    "use strict";
    init_engine();
  }
});

// features/sportsbook/customer/idempotency.ts
async function finishCustomerCommand(prisma, commandId, status3, result) {
  const updated = await prisma.customerCommand.updateMany({ where: { id: commandId, status: "IN_PROGRESS" }, data: { status: status3, result } });
  return updated.count === 1;
}
var init_idempotency = __esm({
  "features/sportsbook/customer/idempotency.ts"() {
    "use strict";
    init_engine();
    init_errors();
  }
});

// features/sportsbook/domain/transaction.ts
function isRetryableTransactionError(error) {
  const value = error;
  const detail = `${value?.name ?? ""} ${value?.message ?? ""} ${String(value?.cause ?? "")}`;
  return ["P2034", "P2002", "40001", "40P01"].includes(value?.code ?? "") || /TransactionWriteConflict|write conflict|deadlock|serialization/i.test(detail);
}
var transactionBackoff;
var init_transaction = __esm({
  "features/sportsbook/domain/transaction.ts"() {
    "use strict";
    transactionBackoff = (attempt) => new Promise((resolve) => setTimeout(resolve, Math.min(15 * 2 ** attempt, 300)));
  }
});

// features/sportsbook/customer/promotions.ts
async function ensureStarterPromotions(prisma, tenantId) {
  const now = /* @__PURE__ */ new Date();
  const currency = (await resolveTenantCurrency(prisma, tenantId)).code;
  await serializable(prisma, async (tx) => {
    for (const fixture of promotionFixtures) {
      let promotion = await tx.promotion.findFirst({ where: { tenantId, key: fixture.key } });
      if (!promotion) {
        const termsHash = evidenceHash({ key: fixture.key, economics: fixture.economics, requirements: fixture.requirements, version: "promotions-v1" });
        promotion = await tx.promotion.create({ data: { tenantId, key: fixture.key, name: fixture.name, description: fixture.description, type: fixture.type, status: "ACTIVE", startsAt: new Date(now.getTime() - 864e5), endsAt: new Date(now.getTime() + 30 * 864e5), budgetMinor: fixture.budgetMinor, currency, termsVersion: "promotions-v1", termsHash } });
        await tx.promotionRuleVersion.create({ data: { tenantId, promotionId: promotion.id, version: 1, eligibility: { kyc: "APPROVED", onePerPlayer: true }, economics: fixture.economics, wageringRequirements: fixture.requirements, abuseControls: { duplicateAccount: "DENY", linkedPaymentMethod: "REVIEW", maxAwardsPerPlayer: 1 }, contributionRules: { sportsbook: 100 }, status: "ACTIVE", effectiveFrom: now, evidenceHash: termsHash } });
        await tx.campaignBudget.create({ data: { tenantId, promotionId: promotion.id, allocatedMinor: fixture.budgetMinor, awardedMinor: "0", redeemedMinor: "0", forfeitedMinor: "0", currency, version: 1, status: "ACTIVE" } });
      }
    }
  });
}
var serializable, promotionFixtures;
var init_promotions = __esm({
  "features/sportsbook/customer/promotions.ts"() {
    "use strict";
    init_auth();
    init_audit();
    init_errors();
    init_idempotency();
    init_engine();
    init_transaction();
    init_currency();
    serializable = async (prisma, work) => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await prisma.$transaction(work, { isolationLevel: "Serializable" });
        } catch (error) {
          if (attempt >= 7 || !isRetryableTransactionError(error)) throw error;
          await transactionBackoff(attempt);
        }
      }
    };
    promotionFixtures = [
      { key: "first-play-free-bet", name: "First play free bet", description: "A $5 restricted free bet. Stake is not returned on a win.", type: "FREE_BET", budgetMinor: "500000", economics: { amountMinor: "500", stakeReturned: false }, requirements: { minimumOdds: "1.50", validStructures: ["STRAIGHT", "PARLAY"] } },
      { key: "weekend-odds-boost", name: "Weekend odds boost", description: "A 10% profit boost capped at $10 for eligible pre-match wagers.", type: "ODDS_BOOST", budgetMinor: "100000", economics: { boostBasisPoints: 1e3, maxBoostMinor: "1000" }, requirements: { minimumOdds: "1.80", validStructures: ["STRAIGHT", "PARLAY"] } },
      { key: "deposit-match", name: "Deposit match", description: "A $10 restricted bonus wallet award with 3\xD7 wagering evidence.", type: "DEPOSIT_MATCH", budgetMinor: "500000", economics: { amountMinor: "1000", stakeReturned: true }, requirements: { wageringMultiple: 3, validStructures: ["STRAIGHT", "PARLAY", "SYSTEM"] } }
    ];
  }
});

// features/sportsbook/customer/limit-enforcement.ts
async function wagerLimitViolation(tx, tenantId, playerId, stakeMinor, now = /* @__PURE__ */ new Date(), sessionId, currency) {
  const wagerCurrency = currency ?? (await resolveTenantCurrency(tx, tenantId)).code;
  const limits = await tx.playerLimit.findMany({ where: { tenantId, playerId, type: { in: ["STAKE", "LOSS", "SESSION"] }, effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, orderBy: { effectiveFrom: "desc" } });
  for (const limit of limits) {
    const maximum = integerMinor(limit.amountMinor), from = periodStart(limit.period ?? "DAILY", now);
    if (maximum === null || maximum < 0n) return { code: "LIMIT_UNAVAILABLE", limitId: limit.id, maximum: 0n, used: 0n };
    if (limit.type !== "SESSION" && limit.currency && limit.currency !== wagerCurrency) continue;
    if (limit.type === "STAKE") {
      const wagers = await tx.wager.findMany({ where: { tenantId, playerId, currency: wagerCurrency, status: { not: "REJECTED" }, createdAt: { gte: from } }, select: { stakeMinor: true } }), used = wagers.reduce((sum, item) => sum + (integerMinor(item.stakeMinor) ?? 0n), 0n);
      if (used + stakeMinor > maximum) return { code: "STAKE_LIMIT_EXCEEDED", limitId: limit.id, maximum, used };
    }
    if (limit.type === "LOSS") {
      const wagers = await tx.wager.findMany({ where: { tenantId, playerId, currency: wagerCurrency, status: { in: ["SETTLED", "CASHED_OUT"] }, createdAt: { gte: from } }, select: { id: true, stakeMinor: true, status: true } }), ids = wagers.map((item) => item.id);
      const [settlements, cashouts] = await Promise.all([tx.settlement.findMany({ where: { tenantId, wagerId: { in: ids } }, orderBy: [{ wagerId: "asc" }, { version: "desc" }] }), tx.cashOutAcceptance.findMany({ where: { tenantId, wagerId: { in: ids }, status: "ACCEPTED", reversalOfId: null }, select: { wagerId: true, amountMinor: true, currency: true } })]);
      const latest = /* @__PURE__ */ new Map();
      for (const settlement of settlements) if (settlement.wagerId && !latest.has(settlement.wagerId)) latest.set(settlement.wagerId, settlement);
      const cashedOut = /* @__PURE__ */ new Map();
      for (const row of cashouts) {
        const amount = integerMinor(row.amountMinor);
        if (amount === null || row.currency && row.currency !== wagerCurrency) return { code: "LOSS_LIMIT_EVIDENCE_UNAVAILABLE", limitId: limit.id, maximum, used: 0n };
        cashedOut.set(row.wagerId, (cashedOut.get(row.wagerId) ?? 0n) + amount);
      }
      let net = 0n;
      for (const wager of wagers) {
        const stake = integerMinor(wager.stakeMinor), settlement = latest.get(wager.id), payout = settlement ? integerMinor(settlement.payoutMinor) : 0n;
        if (stake === null || payout === null || wager.status === "SETTLED" && !settlement) return { code: "LOSS_LIMIT_EVIDENCE_UNAVAILABLE", limitId: limit.id, maximum, used: net };
        net += stake - payout - (cashedOut.get(wager.id) ?? 0n);
      }
      if (net >= maximum) return { code: "LOSS_LIMIT_REACHED", limitId: limit.id, maximum, used: net };
    }
    if (limit.type === "SESSION") {
      const session = sessionId ? await tx.customerSession.findFirst({ where: { id: sessionId, tenantId, playerId } }) : await tx.customerSession.findFirst({ where: { tenantId, playerId, revokedAt: null, expiresAt: { gt: now } }, orderBy: { createdAt: "asc" } });
      if (session) {
        const minutes = BigInt(Math.floor((now.getTime() - session.createdAt.getTime()) / 6e4));
        if (minutes >= maximum) return { code: "SESSION_LIMIT_REACHED", limitId: limit.id, maximum, used: minutes };
      }
    }
  }
  return null;
}
var periodStart, integerMinor;
var init_limit_enforcement = __esm({
  "features/sportsbook/customer/limit-enforcement.ts"() {
    "use strict";
    init_currency();
    periodStart = (period, now) => new Date(now.getTime() - (period === "DAILY" ? 1 : period === "WEEKLY" ? 7 : 30) * 864e5);
    integerMinor = (value) => typeof value === "string" && /^-?\d+$/.test(value) ? BigInt(value) : null;
  }
});

// features/sportsbook/customer/lionbet-regions.ts
var ISO_COUNTRY_CODES, countryLabel, LIONBET_LICENCE_REGIONS, LIONBET_LICENCE_REGION_CODES;
var init_lionbet_regions = __esm({
  "features/sportsbook/customer/lionbet-regions.ts"() {
    "use strict";
    ISO_COUNTRY_CODES = `
  AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE
  BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD
  CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM
  DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF
  GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU
  ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN
  KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME
  MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA
  NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM
  PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI
  SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK
  TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI
  VN VU WF WS YE YT ZA ZM ZW
`.trim().split(/\s+/);
    countryLabel = (code) => {
      try {
        return new Intl.DisplayNames(["en-GB"], { type: "region" }).of(code) ?? code;
      } catch {
        return code;
      }
    };
    LIONBET_LICENCE_REGIONS = [
      ...ISO_COUNTRY_CODES.map((code) => ({ code, label: code === "GB" ? "United Kingdom (Great Britain; not Northern Ireland)" : countryLabel(code) })),
      { code: "GB-NIR", label: "Northern Ireland (separate from a Great Britain licence)" }
    ].sort((a, b) => a.label.localeCompare(b.label, "en-GB"));
    LIONBET_LICENCE_REGION_CODES = LIONBET_LICENCE_REGIONS.map((region) => region.code);
  }
});

// features/sportsbook/customer/licensed-area.ts
async function licensedRegions(db, tenantId, now = /* @__PURE__ */ new Date()) {
  const licences = await db.operatorLicence.findMany({ where: { tenantId, status: "ACTIVE", expiresAt: { gt: now } }, select: { permittedRegions: true } });
  const regions = /* @__PURE__ */ new Set();
  for (const licence of licences) for (const region of Array.isArray(licence.permittedRegions) ? licence.permittedRegions : []) {
    const code = String(region).trim().toUpperCase();
    if (/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/.test(code)) regions.add(code);
  }
  return [...regions].sort();
}
function evidenceInLicensedArea(regions, evidence) {
  const value = evidence && typeof evidence === "object" ? evidence : {};
  const country = typeof value.countryCode === "string" ? value.countryCode.toUpperCase() : "";
  const region = typeof value.region === "string" ? value.region.toUpperCase() : "";
  if (!country) return false;
  if (regions.some((code) => code.startsWith(`${country}-`))) return Boolean(region) && regions.includes(`${country}-${region}`);
  return regions.includes(country);
}
var init_licensed_area = __esm({
  "features/sportsbook/customer/licensed-area.ts"() {
    "use strict";
    init_lionbet_regions();
  }
});

// features/sportsbook/customer/acceptance-gates.ts
async function currentGeoApproved(tx, tenantId, playerId, now) {
  const latest = await tx.geoCheck.findFirst({
    where: { tenantId, checkedAt: { not: null, lte: now }, geoSession: { tenantId, playerId } },
    include: { geoSession: true },
    orderBy: [{ checkedAt: "desc" }, { createdAt: "desc" }]
  });
  if (!latest || latest.decision !== "ALLOW" || !latest.checkedAt) return false;
  if (now.getTime() - latest.checkedAt.getTime() > GEO_DECISION_MAX_AGE_MS) return false;
  const session = latest.geoSession;
  if (!(session && session.status === "ACTIVE" && (!session.expiresAt || session.expiresAt > now))) return false;
  return evidenceInLicensedArea(await licensedRegions(tx, tenantId, now), latest.coarseEvidence);
}
async function currentKycApproved(tx, tenantId, player, now) {
  if (player.kycStatus !== "APPROVED") return false;
  const latest = await tx.verificationCase.findFirst({ where: { tenantId, playerId: player.id, type: "KYC" }, orderBy: { createdAt: "desc" } });
  return Boolean(latest && latest.status === "APPROVED" && (!latest.expiresAt || latest.expiresAt > now));
}
async function currentWagerProvenance(tx, tenantId) {
  const channel = await tx.operatorChannel.findFirst({
    where: { tenantId, type: "WEB", status: { in: ["ACTIVE", "PENDING"] } },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }]
  });
  return {
    channelId: channel?.id ?? null,
    brandId: channel?.brandId ?? null,
    legalEntityId: channel?.legalEntityId ?? null,
    operatorJurisdictionId: channel?.operatorJurisdictionId ?? null
  };
}
async function riskLimitViolation(tx, input) {
  const { tenantId, playerId, currency, now } = input;
  const rules2 = await tx.limitRule.findMany({
    where: { tenantId, currency, profile: { tenantId, status: "ACTIVE", OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }], AND: [{ OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }] } },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }]
  });
  const marketIds = new Set(input.allocations.map((item) => item.marketId));
  const eventIds = new Set(input.allocations.flatMap((item) => item.eventId ? [item.eventId] : []));
  const newLiability = input.allocations.reduce((sum, item) => sum + item.liabilityMinor, 0n);
  for (const rule of rules2) {
    const scope = String(rule.scopeType || "").toUpperCase();
    const scopeId = String(rule.scopeId || "");
    const applies = scope === "TENANT" ? !scopeId || scopeId === tenantId : scope === "PLAYER" ? scopeId === playerId : scope === "EVENT" ? eventIds.has(scopeId) : scope === "MARKET" ? marketIds.has(scopeId) : false;
    if (!applies) continue;
    const maxStake = money(rule.maxStakeMinor), maxPayout = money(rule.maxPayoutMinor), maxLiability = money(rule.maxLiabilityMinor);
    if (maxStake !== null && input.stakeMinor > maxStake) return { code: "LIMIT_RULE_EXCEEDED", limitRuleId: rule.id };
    if (maxPayout !== null && input.potentialReturnMinor > maxPayout) return { code: "LIMIT_RULE_EXCEEDED", limitRuleId: rule.id };
    if (maxLiability === null) continue;
    let added = 0n;
    let where;
    if (scope === "MARKET") {
      added = input.allocations.filter((item) => item.marketId === scopeId).reduce((sum, item) => sum + item.liabilityMinor, 0n);
      where = { marketId: scopeId };
    } else if (scope === "EVENT") {
      const markets = await tx.market.findMany({ where: { tenantId, eventId: scopeId }, select: { id: true } });
      const ids = markets.map((item) => item.id);
      added = input.allocations.filter((item) => item.eventId === scopeId).reduce((sum, item) => sum + item.liabilityMinor, 0n);
      where = { marketId: { in: ids } };
    } else if (scope === "PLAYER") {
      added = newLiability;
      where = { wager: { playerId } };
    } else {
      added = newLiability;
      where = {};
    }
    const open = await tx.wagerExposureAllocation.findMany({ where: { tenantId, status: { not: "CLOSED" }, wager: { currency }, ...where }, select: { remainingLiabilityMinor: true } });
    const current = open.reduce((sum, item) => sum + (money(item.remainingLiabilityMinor) ?? 0n), 0n);
    if (current + added > maxLiability) return { code: "LIABILITY_LIMIT_EXCEEDED", limitRuleId: rule.id };
  }
  return null;
}
var GEO_DECISION_MAX_AGE_MS, money;
var init_acceptance_gates = __esm({
  "features/sportsbook/customer/acceptance-gates.ts"() {
    "use strict";
    init_licensed_area();
    GEO_DECISION_MAX_AGE_MS = 864e5;
    money = (value) => value && /^\d+$/.test(value) ? BigInt(value) : null;
  }
});

// features/sportsbook/domain/result-facts.ts
function parseCanonicalSelectionFacts(payload, expectedEventId) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("INVALID_CANONICAL_RESULT");
  const body = payload;
  if (body.schemaVersion !== "openfront.selection-results.v1" || typeof body.eventId !== "string" || !body.eventId.trim()) throw new Error("INVALID_CANONICAL_RESULT");
  if (body.eventId.length > MAX_KEY_LENGTH || body.eventId.includes("\0")) throw new Error("INVALID_CANONICAL_RESULT");
  if (expectedEventId && body.eventId !== expectedEventId) throw new Error("RESULT_EVENT_MISMATCH");
  if (!Array.isArray(body.selections) || body.selections.length === 0) throw new Error("CANONICAL_SELECTION_FACTS_REQUIRED");
  if (body.selections.length > MAX_CANONICAL_SELECTION_FACTS) throw new Error("CANONICAL_SELECTION_FACTS_LIMIT_EXCEEDED");
  const seen = /* @__PURE__ */ new Set();
  const facts = body.selections.map((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_CANONICAL_SELECTION_FACT");
    const row = value;
    if (typeof row.marketKey !== "string" || !row.marketKey.trim() || typeof row.selectionKey !== "string" || !row.selectionKey.trim() || typeof row.outcome !== "string" || !outcomes.has(row.outcome)) {
      throw new Error("INVALID_CANONICAL_SELECTION_FACT");
    }
    if (row.marketKey.length > MAX_KEY_LENGTH || row.selectionKey.length > MAX_KEY_LENGTH || row.marketKey.includes("\0") || row.selectionKey.includes("\0")) throw new Error("INVALID_CANONICAL_SELECTION_FACT");
    const identity = `${row.marketKey}\0${row.selectionKey}`;
    if (seen.has(identity)) throw new Error("DUPLICATE_CANONICAL_SELECTION_FACT");
    seen.add(identity);
    const factorNumerator = row.factorNumerator;
    const factorDenominator = row.factorDenominator;
    if (row.outcome === "DEAD_HEAT") {
      if (typeof factorNumerator !== "string" || typeof factorDenominator !== "string" || factorNumerator.length > MAX_FACTOR_DIGITS || factorDenominator.length > MAX_FACTOR_DIGITS || !/^\d+$/.test(factorNumerator) || !/^\d+$/.test(factorDenominator) || BigInt(factorNumerator) <= 0n || BigInt(factorDenominator) <= 0n || BigInt(factorNumerator) > BigInt(factorDenominator)) {
        throw new Error("INVALID_DEAD_HEAT_FACTOR");
      }
    } else if (factorNumerator !== void 0 || factorDenominator !== void 0) {
      throw new Error("UNEXPECTED_SELECTION_FACTOR");
    }
    return {
      marketKey: row.marketKey,
      selectionKey: row.selectionKey,
      outcome: row.outcome,
      ...typeof factorNumerator === "string" ? { factorNumerator } : {},
      ...typeof factorDenominator === "string" ? { factorDenominator } : {}
    };
  });
  return { eventId: body.eventId, facts };
}
function resolveCanonicalSelectionFact(payload, eventId, marketKey, selectionKey) {
  const { facts } = parseCanonicalSelectionFacts(payload, eventId);
  return facts.find((fact) => fact.marketKey === marketKey && fact.selectionKey === selectionKey) ?? null;
}
var MAX_CANONICAL_SELECTION_FACTS, MAX_KEY_LENGTH, MAX_FACTOR_DIGITS, outcomes;
var init_result_facts = __esm({
  "features/sportsbook/domain/result-facts.ts"() {
    "use strict";
    MAX_CANONICAL_SELECTION_FACTS = 1024;
    MAX_KEY_LENGTH = 128;
    MAX_FACTOR_DIGITS = 18;
    outcomes = /* @__PURE__ */ new Set(["WIN", "LOSS", "PUSH", "VOID", "DEAD_HEAT"]);
  }
});

// features/sportsbook/domain/ledger-reconciliation.ts
function analyzeJournalBalances(entries) {
  const groups = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    const key2 = `${entry.transactionId}\0${entry.currency}`;
    const group = groups.get(key2) ?? { transactionId: entry.transactionId, currency: entry.currency, debitMinor: 0n, creditMinor: 0n };
    const amount = BigInt(entry.amountMinor);
    if (amount < 0n || !["DEBIT", "CREDIT"].includes(entry.side)) throw new Error("INVALID_JOURNAL_ENTRY");
    if (entry.side === "DEBIT") group.debitMinor += amount;
    else group.creditMinor += amount;
    groups.set(key2, group);
  }
  const transactions = [...groups.values()].map((group) => ({ ...group, differenceMinor: group.debitMinor - group.creditMinor }));
  const unbalanced = transactions.filter((item) => item.differenceMinor !== 0n);
  const absoluteDifferenceMinor = unbalanced.reduce((sum, item) => sum + (item.differenceMinor < 0n ? -item.differenceMinor : item.differenceMinor), 0n);
  return { transactions, unbalanced, absoluteDifferenceMinor };
}
var init_ledger_reconciliation = __esm({
  "features/sportsbook/domain/ledger-reconciliation.ts"() {
    "use strict";
  }
});

// features/sportsbook/domain/house-rules.ts
async function activeHouseRule(tx, tenantId, market, now) {
  const event = await tx.event.findFirst({ where: { id: market.eventId ?? "", tenantId }, include: { competition: { include: { sport: true } } } });
  const sportKey = event?.competition?.sport?.key ?? "";
  const candidates = await tx.houseRuleVersion.findMany({ where: { tenantId, status: "ACTIVE", effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] } });
  const eligible = candidates.filter((rule) => !rule.name.startsWith("teaser:") && (!specific(rule.sportKey) || rule.sportKey === sportKey) && (!specific(rule.marketDefinitionKey) || rule.marketDefinitionKey === market.definitionKey));
  eligible.sort((left, right) => Number(specific(right.marketDefinitionKey)) - Number(specific(left.marketDefinitionKey)) || Number(specific(right.sportKey)) - Number(specific(left.sportKey)) || Number(right.version) - Number(left.version));
  if (eligible.length > 1) {
    const [left, right] = eligible;
    if (specific(left.marketDefinitionKey) === specific(right.marketDefinitionKey) && specific(left.sportKey) === specific(right.sportKey) && left.version === right.version) throw new Error("AMBIGUOUS_HOUSE_RULE");
  }
  return eligible[0] ?? null;
}
async function approvedHouseRuleEvidence(tx, tenantId, rule) {
  if (rule.tenantId !== tenantId || !rule.approvalRequestId || rule.semanticHash !== evidenceHash({ action: "HOUSE_RULE", name: rule.name, sportKey: rule.sportKey, marketDefinitionKey: rule.marketDefinitionKey, rules: rule.rules, effectiveFrom: rule.effectiveFrom })) return null;
  const approval = await tx.approvalRequest.findFirst({ where: { id: rule.approvalRequestId, tenantId, action: `HOUSE_RULE:${rule.name}`, payloadHash: rule.semanticHash, status: "APPROVED" } });
  return approval?.approverId && approval.requesterId !== approval.approverId ? approval : null;
}
var specific;
var init_house_rules = __esm({
  "features/sportsbook/domain/house-rules.ts"() {
    "use strict";
    init_engine();
    specific = (key2) => Boolean(key2 && key2 !== "*");
  }
});

// features/sportsbook/domain/result-approval.ts
function resultApprovalHash(result) {
  if (!result.tenantId || !result.eventId || !result.providerConnectionId || evidenceHash(result.payload) !== result.payloadHash) throw new Error("RESULT_CONTENT_EVIDENCE_MISMATCH");
  return evidenceHash({ action: "APPROVE_RESULT", tenantId: result.tenantId, resultVersionId: result.id, eventId: result.eventId, providerConnectionId: result.providerConnectionId, version: result.version, payloadHash: result.payloadHash });
}
var init_result_approval = __esm({
  "features/sportsbook/domain/result-approval.ts"() {
    "use strict";
    init_engine();
  }
});

// features/keystone/lib/email-layout.ts
function storeNameFromEnv(fallback = "Sportsbook") {
  const match = /^\s*"?([^"<]+?)"?\s*</.exec(process.env.SMTP_FROM || "");
  return match?.[1]?.trim() || fallback;
}
function emailButton(label, href) {
  return `<table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin:8px 0 24px;">
<tr><td class="em-btn" align="center" bgcolor="${C.button}" style="border-radius:8px;background:${C.button};">
<a class="em-btn-a" href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;color:${C.buttonText};text-decoration:none;border-radius:8px;">${escapeHtml(label)}</a>
</td></tr></table>`;
}
function emailLayout(input) {
  const store = escapeHtml(input.storeName || storeNameFromEnv());
  const support = escapeHtml(input.supportEmail || SUPPORT_EMAIL);
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(input.title)}</title>
<style>
:root { color-scheme: light dark; supported-color-schemes: light dark; }
body { margin:0; padding:0; -webkit-text-size-adjust:100%; }
a { color:${C.link}; }
@media (max-width: 620px) { .em-pad { padding-left:20px !important; padding-right:20px !important; } }
@media (prefers-color-scheme: dark) {
  .em-canvas { background:#09090b !important; }
  .em-card { background:#18181b !important; border-color:#27272a !important; }
  .em-text { color:#fafafa !important; }
  .em-muted { color:#a1a1aa !important; }
  .em-line { border-color:#3f3f46 !important; }
  .em-panel { background:#27272a !important; border-color:#3f3f46 !important; color:#fafafa !important; }
  .em-btn { background:#fafafa !important; }
  .em-btn-a { color:#18181b !important; }
  .em-link { color:#fafafa !important; }
}
[data-ogsc] .em-text { color:#fafafa !important; }
[data-ogsc] .em-muted { color:#a1a1aa !important; }
[data-ogsb] .em-canvas { background:#09090b !important; }
[data-ogsb] .em-card { background:#18181b !important; }
</style>
</head>
<body class="em-canvas" style="margin:0;padding:0;background:${C.canvas};">
${input.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(input.preheader)}</div>` : ""}
<table role="presentation" class="em-canvas" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${C.canvas}" style="background:${C.canvas};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:600px;">
<tr><td class="em-pad" style="padding:8px 32px 20px;font-family:${FONT};font-size:18px;line-height:24px;font-weight:700;letter-spacing:-0.01em;"><span class="em-text" style="color:${C.text};">${store}</span></td></tr>
<tr><td class="em-card" bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-radius:12px;">
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
<tr><td class="em-pad" style="padding:32px 32px 16px;">
<h1 class="em-text" style="margin:0 0 16px;font-family:${FONT};font-size:24px;line-height:32px;font-weight:700;letter-spacing:-0.02em;color:${C.text};">${escapeHtml(input.title)}</h1>
${input.body}
</td></tr>
</table>
</td></tr>
<tr><td class="em-pad" style="padding:20px 32px 8px;font-family:${FONT};font-size:13px;line-height:20px;color:${C.subtle};">
<span class="em-muted" style="color:${C.subtle};">${input.footerNote ? `${input.footerNote}<br>` : ""}Questions? Email <a class="em-link" href="mailto:${support}" style="color:${C.muted};text-decoration:underline;">${support}</a>.<br>${store}</span>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
var SUPPORT_EMAIL, FONT, C, escapeHtml, p, emailParagraph, emailMuted;
var init_email_layout = __esm({
  "features/keystone/lib/email-layout.ts"() {
    "use strict";
    SUPPORT_EMAIL = "hello@sportsbook.openship.org";
    FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
    C = {
      canvas: "#f4f4f5",
      card: "#ffffff",
      text: "#18181b",
      muted: "#52525b",
      subtle: "#71717a",
      line: "#e4e4e7",
      panel: "#fafafa",
      button: "#18181b",
      buttonText: "#ffffff",
      link: "#18181b"
    };
    escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    p = (html, style = "") => `<p class="em-text" style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:24px;color:${C.text};${style}">${html}</p>`;
    emailParagraph = p;
    emailMuted = (html) => `<p class="em-muted" style="margin:0 0 16px;font-family:${FONT};font-size:14px;line-height:22px;color:${C.muted};">${html}</p>`;
  }
});

// features/keystone/lib/mail.ts
function getBaseUrlForEmails() {
  if (process.env.SMTP_STORE_LINK) {
    return process.env.SMTP_STORE_LINK;
  }
  console.warn("SMTP_STORE_LINK not set. Please add SMTP_STORE_LINK to your environment variables for email links to work properly.");
  return "";
}
function passwordResetEmail({ url }) {
  return emailLayout({
    preheader: "Use this link to choose a new password.",
    title: "Reset your password",
    body: `${emailParagraph("We received a request to reset the password for your account. Use the button below to choose a new one.")}
${emailButton("Reset password", url)}
${emailMuted("If you did not request this, you can safely ignore this email. Your password will not change.")}`
  });
}
async function sendPasswordResetEmail(resetToken, to, baseUrl) {
  const frontendUrl = baseUrl || getBaseUrlForEmails();
  const info = await transport.sendMail({
    to,
    from: process.env.SMTP_FROM,
    subject: "Your password reset token!",
    html: passwordResetEmail({
      url: `${frontendUrl}/dashboard/reset?token=${resetToken}`
    })
  });
  if (process.env.SMTP_USER?.includes("ethereal.email")) {
    console.log(`\u{1F4E7} Message Sent!  Preview it at ${(0, import_nodemailer.getTestMessageUrl)(info)}`);
  }
}
var import_nodemailer, transport;
var init_mail = __esm({
  "features/keystone/lib/mail.ts"() {
    "use strict";
    import_nodemailer = require("nodemailer");
    init_email_layout();
    transport = (0, import_nodemailer.createTransport)({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
      },
      disableFileAccess: true,
      disableUrlAccess: true
    });
  }
});

// features/keystone/mutations/approval-control.ts
async function assertCurrentActor(tx, context, tenantId, capability) {
  if (isTrustedInternalContext(context, capability)) {
    if (context.trustedTenantId !== tenantId) throw new Error("Not found");
    return String(context.trustedActorId);
  }
  const actorId = context?.session?.itemId;
  if (!actorId) throw new Error("Not found");
  await lockUser(tx, actorId);
  const user = await tx.user.findUnique({ where: { id: actorId }, include: { role: true, tenant: true } });
  if (!holdsTenantCapability(user, tenantId, capability) || !user.operatorMfaEnabled) throw new Error("Not found");
  return actorId;
}
async function assertApprovalAuthority(tx, approval, executorId) {
  if (!approval.approverId || approval.approverId === approval.requesterId) throw new Error("DUAL_CONTROL_REQUIRED");
  if (approval.approverId === executorId) throw new Error("DUAL_CONTROL_REQUIRED");
  await lockUser(tx, approval.approverId);
  const [approver, requester] = await Promise.all([
    tx.user.findUnique({ where: { id: approval.approverId }, include: { role: true, tenant: true } }),
    tx.user.findUnique({ where: { id: approval.requesterId }, select: { id: true, tenantId: true } })
  ]);
  if (!holdsTenantCapability(approver, approval.tenantId, "canApproveSensitiveActions")) throw new Error("APPROVER_AUTHORITY_NOT_CURRENT");
  if (!requester || requester.tenantId !== approval.tenantId) throw new Error("REQUESTER_AUTHORITY_NOT_CURRENT");
}
async function consumeApproval(tx, context, input) {
  const executorId = await assertCurrentActor(tx, context, input.tenantId, input.capability);
  await tx.$queryRaw`SELECT id FROM "ApprovalRequest" WHERE id = ${input.approvalId} AND tenant = ${input.tenantId} FOR UPDATE`;
  const row = await tx.approvalRequest.findFirst({ where: { id: input.approvalId, tenantId: input.tenantId, action: input.action, payloadHash: input.payloadHash, status: "APPROVED" } });
  if (!row?.approverId || row.approverId === row.requesterId) throw new Error("DUAL_CONTROL_REQUIRED");
  if (row.consumedAt) {
    if (input.consumedKey && row.consumedKey === input.consumedKey) return { ...row, replay: true };
    throw new Error("APPROVAL_ALREADY_CONSUMED");
  }
  if (!row.expiresAt) throw new Error("APPROVAL_REAPPROVAL_REQUIRED");
  if (new Date(row.expiresAt) <= /* @__PURE__ */ new Date()) throw new Error("APPROVAL_EXPIRED");
  await assertApprovalAuthority(tx, { tenantId: input.tenantId, requesterId: row.requesterId, approverId: row.approverId }, executorId);
  const claimed = await tx.approvalRequest.updateMany({
    where: { id: row.id, tenantId: input.tenantId, status: "APPROVED", consumedAt: null, expiresAt: { gt: /* @__PURE__ */ new Date() } },
    data: { consumedAt: /* @__PURE__ */ new Date(), consumedById: executorId, consumedKey: input.consumedKey ?? row.id }
  });
  if (claimed.count !== 1) throw new Error("APPROVAL_ALREADY_CONSUMED");
  return { ...row, replay: false };
}
var APPROVAL_TTL_MS, approvalExpiry, reviewPayload, approvalReview, isTrustedInternalContext, lockUser, holdsTenantCapability;
var init_approval_control = __esm({
  "features/keystone/mutations/approval-control.ts"() {
    "use strict";
    APPROVAL_TTL_MS = 24 * 60 * 60 * 1e3;
    approvalExpiry = (from = /* @__PURE__ */ new Date()) => new Date(from.getTime() + APPROVAL_TTL_MS);
    reviewPayload = (value) => JSON.parse(JSON.stringify(value ?? null));
    approvalReview = (payload) => ({ requestPayload: reviewPayload(payload), expiresAt: approvalExpiry() });
    isTrustedInternalContext = (context, capability) => Boolean(context?.trustedTenantId && context?.trustedActorId && context?.trustedCapabilities?.includes(capability));
    lockUser = (tx, userId) => tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR SHARE`;
    holdsTenantCapability = (user, tenantId, capability) => Boolean(user && user.tenantId === tenantId && user.role && user.role.tenantId === tenantId && user.role[capability] && user.tenant?.status === "ACTIVE");
  }
});

// features/keystone/mutations/setting-policy.ts
async function normalizeTenantSetting(tx, tenantId, key2, raw) {
  const definition = await tx.configDefinition.findFirst({ where: { tenantId, key: key2 } });
  if (!definition) throw new Error("SETTING_NOT_DEFINED");
  if (definition.secret) throw new Error("SECRET_SETTING_NOT_SUPPORTED");
  const scopes = Array.isArray(definition.allowedScopes) ? definition.allowedScopes.map(String) : [];
  if (!scopes.includes("TENANT")) throw new Error("SETTING_SCOPE_NOT_ALLOWED");
  const text9 = String(raw ?? "").trim();
  let value;
  switch (definition.valueType) {
    case "MONEY":
      if (!/^\d+$/.test(text9)) throw new Error("INVALID_SETTING_VALUE");
      value = text9;
      break;
    case "INTEGER":
      if (!/^-?\d+$/.test(text9) || !Number.isSafeInteger(Number(text9))) throw new Error("INVALID_SETTING_VALUE");
      value = Number(text9);
      break;
    case "BOOLEAN":
      if (text9 !== "true" && text9 !== "false") throw new Error("INVALID_SETTING_VALUE");
      value = text9 === "true";
      break;
    case "JSON":
      try {
        value = JSON.parse(text9);
      } catch {
        throw new Error("INVALID_SETTING_VALUE");
      }
      if (!value || typeof value !== "object") throw new Error("INVALID_SETTING_VALUE");
      break;
    case "STRING":
      if (!text9) throw new Error("INVALID_SETTING_VALUE");
      value = text9;
      break;
    default:
      throw new Error("SETTING_TYPE_UNSUPPORTED");
  }
  return { definition, value, valueType: String(definition.valueType) };
}
var init_setting_policy = __esm({
  "features/keystone/mutations/setting-policy.ts"() {
    "use strict";
  }
});

// features/sportsbook/domain/zoned-time.ts
function wallClockMs(instant2, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(instant2));
  const value = (type) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second")) + (instant2 % 1e3 + 1e3) % 1e3;
}
function validTimeZone(timeZone) {
  if (!timeZone) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return null;
  }
}
function resolveOperatorInstant(value, timeZone, label = "TIME") {
  const text9 = typeof value === "string" ? value.trim() : "";
  if (!text9) throw new Error(`INVALID_${label}`);
  if (EXPLICIT_OFFSET.test(text9)) {
    const instant2 = new Date(text9);
    if (Number.isNaN(instant2.getTime())) throw new Error(`INVALID_${label}`);
    return instant2;
  }
  const match = LOCAL_INPUT.exec(text9);
  if (!match) throw new Error(`INVALID_${label}`);
  const zone = validTimeZone(timeZone);
  if (!zone) throw new Error(`${label}_TIMEZONE_NOT_CONFIGURED`);
  const [, y, mo, d, h, mi, s, ms] = match;
  const local = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0), Number((ms ?? "0").padEnd(3, "0")));
  const check = new Date(local);
  if (check.getUTCFullYear() !== Number(y) || check.getUTCMonth() !== Number(mo) - 1 || check.getUTCDate() !== Number(d) || check.getUTCHours() !== Number(h) || check.getUTCMinutes() !== Number(mi)) throw new Error(`INVALID_${label}`);
  const offsets = new Set([-2, 0, 2].map((days) => {
    const probe = local + days * 864e5;
    return wallClockMs(probe, zone) - probe;
  }));
  const candidates = [...new Set([...offsets].map((offset) => local - offset))].filter((instant2) => wallClockMs(instant2, zone) === local);
  if (candidates.length === 0) throw new Error(`NONEXISTENT_LOCAL_${label}`);
  if (candidates.length > 1) throw new Error(`AMBIGUOUS_LOCAL_${label}_PROVIDE_OFFSET`);
  return new Date(candidates[0]);
}
async function tenantTimeZone(tx, tenantId) {
  const [tenant4, locale] = await Promise.all([
    tx.tenant.findUnique({ where: { id: tenantId }, select: { defaultTimezone: true } }),
    tx.brandLocale.findFirst({ where: { tenantId, status: "ACTIVE" }, orderBy: [{ default: "desc" }, { createdAt: "asc" }], select: { timezone: true } })
  ]);
  return validTimeZone(tenant4?.defaultTimezone) ?? validTimeZone(locale?.timezone) ?? "UTC";
}
var LOCAL_INPUT, EXPLICIT_OFFSET;
var init_zoned_time = __esm({
  "features/sportsbook/domain/zoned-time.ts"() {
    "use strict";
    LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;
    EXPLICIT_OFFSET = /(?:Z|[+-]\d{2}:?\d{2})$/i;
  }
});

// features/sportsbook/settlement/full-straight.ts
async function assertCurrentRiskOperator(tx, tenantId, actorId) {
  await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
  await tx.$queryRaw`SELECT id FROM "Tenant" WHERE id = ${tenantId} FOR SHARE`;
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${actorId} AND tenant = ${tenantId} FOR SHARE`;
  const user = await tx.user.findFirst({ where: { id: actorId, tenantId }, include: { role: true } });
  if (!user?.roleId) fail("SETTLEMENT_AUTHORITY_REQUIRED");
  await tx.$queryRaw`SELECT id FROM "Role" WHERE id = ${user.roleId} FOR SHARE`;
  const current = await tx.user.findFirst({ where: { id: actorId, tenantId }, include: { role: true } });
  const tenant4 = await tx.tenant.findFirst({ where: { id: tenantId, status: "ACTIVE" } });
  if (!tenant4 || current?.roleId !== user.roleId || !current?.role?.canManageRisk || !current.operatorMfaEnabled) fail("SETTLEMENT_AUTHORITY_REQUIRED");
}
async function assertApprovalIdentities(tx, tenantId, approval) {
  for (const [id, approver] of [[approval.requesterId, false], [approval.approverId, true]]) {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id} AND tenant = ${tenantId} FOR SHARE`;
    const user = await tx.user.findFirst({ where: { id, tenantId }, include: { role: true } });
    if (!user?.roleId) fail("APPROVAL_PRINCIPAL_SCOPE_REQUIRED");
    await tx.$queryRaw`SELECT id FROM "Role" WHERE id = ${user.roleId} FOR SHARE`;
    const current = await tx.user.findFirst({ where: { id, tenantId }, include: { role: true } });
    if (!current?.operatorMfaEnabled || (approver ? !current.role?.canApproveSensitiveActions : !current.role?.canTrade && !current.role?.canManageSportsbook)) fail("APPROVAL_PRINCIPAL_SCOPE_REQUIRED");
  }
}
async function loadFullStraightPlan(tx, tenantId, wagerId) {
  await lockWagerForSettlement(tx, tenantId, wagerId);
  const wager = await tx.wager.findFirst({ where: { id: wagerId, tenantId } });
  if (!wager?.playerId || wager.structure !== "STRAIGHT") fail("UNSUPPORTED_FULL_STRAIGHT_CONTRACT");
  if (!["ACCEPTED", "OPEN", "GRADED"].includes(wager.status) || wager.bonusAwardId || wager.promotionId) fail("UNSUPPORTED_FULL_STRAIGHT_STATE_OR_FUNDING");
  const settled = await tx.settlement.findFirst({ where: { tenantId, wagerId } });
  if (settled) fail("WAGER_ALREADY_SETTLED");
  const part = one(await tx.wagerPart.findMany({ where: { tenantId, wagerId }, take: 2 }), "FULL_STRAIGHT_PART_COVERAGE_REQUIRED");
  const leg = one(await tx.wagerLeg.findMany({ where: { tenantId, wagerId }, take: 2 }), "FULL_STRAIGHT_LEG_COVERAGE_REQUIRED");
  if (part.partIndex !== 0 || part.status !== "OPEN" || leg.wagerPartId !== part.id || leg.legIndex !== 0 || minor(part.stakeMinor) !== minor(wager.stakeMinor) || minor(part.potentialReturnMinor) !== minor(wager.potentialReturnMinor)) fail("ACCEPTED_PART_EVIDENCE_MISMATCH");
  if (await tx.cashOutAcceptance.findFirst({ where: { tenantId, wagerId } })) fail("CASHOUT_SETTLEMENT_PLAN_REQUIRED");
  await tx.$queryRaw`SELECT id FROM "Player" WHERE id = ${wager.playerId} AND tenant = ${tenantId} FOR SHARE`;
  if (!await tx.player.findFirst({ where: { id: wager.playerId, tenantId } })) fail("SETTLEMENT_PLAYER_SCOPE_MISMATCH");
  const selection = await tx.selection.findFirst({ where: { id: leg.selectionKey, tenantId }, include: { market: true } });
  if (!selection?.market || selection.market.id !== leg.marketKey || selection.market.eventId !== leg.eventKey) fail("SETTLEMENT_SELECTION_SCOPE_MISMATCH");
  const acceptedSnapshot = await tx.priceSnapshot.findFirst({ where: { id: leg.snapshotId, tenantId, selectionId: leg.selectionKey } });
  if (!acceptedSnapshot?.providerConnectionId || acceptedSnapshot.decimalOdds !== leg.decimalOdds || String(acceptedSnapshot.line ?? "") !== leg.line || !await tx.providerConnection.findFirst({ where: { id: acceptedSnapshot.providerConnectionId, tenantId } })) fail("ACCEPTED_PRICE_SOURCE_SCOPE_REQUIRED");
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${leg.eventKey} AND tenant = ${tenantId} FOR SHARE`;
  await tx.$queryRaw`SELECT id FROM "Selection" WHERE id = ${leg.selectionKey} AND tenant = ${tenantId} FOR SHARE`;
  const result = one(await tx.resultVersion.findMany({ where: { tenantId, eventId: leg.eventKey, status: "APPROVED" }, take: 2 }), "ONE_APPROVED_RESULT_REQUIRED");
  await tx.$queryRaw`SELECT id FROM "ResultVersion" WHERE id = ${result.id} AND tenant = ${tenantId} FOR SHARE`;
  const approval = await tx.approvalRequest.findFirst({ where: { tenantId, action: "APPROVE_RESULT", payloadHash: resultApprovalHash(result), status: "APPROVED" } });
  if (!approval?.approverId || approval.requesterId === approval.approverId || !result.approvedAt) fail("INDEPENDENT_RESULT_EVIDENCE_REQUIRED");
  await assertApprovalIdentities(tx, tenantId, approval);
  if (!await tx.providerConnection.findFirst({ where: { id: result.providerConnectionId, tenantId } })) fail("RESULT_SOURCE_SCOPE_MISMATCH");
  const fact = resolveCanonicalSelectionFact(result.payload, leg.eventKey, leg.marketKey, selection.key);
  if (!fact) fail("CANONICAL_SELECTION_RESULT_REQUIRED");
  if (!["WIN", "LOSS", "VOID"].includes(fact.outcome)) fail("UNSUPPORTED_FULL_STRAIGHT_OUTCOME");
  const grade = one(await tx.legGrade.findMany({ where: { tenantId, wagerLegId: leg.id, marketGrade: { resultVersionId: result.id } }, include: { marketGrade: true }, take: 2 }), "EXACT_SELECTION_GRADE_COVERAGE_REQUIRED");
  const marketGrade = grade.marketGrade, trace = marketGrade?.trace;
  if (!marketGrade || marketGrade.tenantId !== tenantId || marketGrade.marketId !== leg.marketKey || marketGrade.resultVersionId !== result.id || trace?.selectionId !== leg.selectionKey || trace?.selectionKey !== selection.key || trace?.resultHash !== result.payloadHash || trace?.factHash !== evidenceHash(fact) || grade.outcome !== fact.outcome || marketGrade.outcome !== fact.outcome || grade.factorNumerator || grade.factorDenominator || marketGrade.factorNumerator || marketGrade.factorDenominator) fail("SELECTION_GRADE_EVIDENCE_MISMATCH");
  if (marketGrade.inputHash !== evidenceHash({ marketId: leg.marketKey, selectionId: leg.selectionKey, resultVersionId: result.id, outcome: fact.outcome, factorNumerator: null, factorDenominator: null, ruleVersion: marketGrade.ruleVersion, ruleHash: trace.ruleHash, resultHash: result.payloadHash }) || grade.inputHash !== evidenceHash({ gradeId: marketGrade.id, legId: leg.id, selectionId: leg.selectionKey })) fail("GRADE_CONTENT_EVIDENCE_MISMATCH");
  const rule = await tx.houseRuleVersion.findFirst({ where: { id: trace.ruleId, tenantId } });
  if (!rule || `${rule.name}@${rule.version}` !== leg.ruleVersion || marketGrade.ruleVersion !== leg.ruleVersion || rule.semanticHash !== trace.ruleHash) fail("ACCEPTED_RULE_EVIDENCE_REQUIRED");
  await tx.$queryRaw`SELECT id FROM "HouseRuleVersion" WHERE id = ${rule.id} AND tenant = ${tenantId} FOR SHARE`;
  const ruleApproval = await tx.approvalRequest.findFirst({ where: { id: rule.approvalRequestId ?? "", tenantId, action: `HOUSE_RULE:${rule.name}`, payloadHash: rule.semanticHash, status: "APPROVED" } });
  if (!ruleApproval?.approverId || ruleApproval.approverId === ruleApproval.requesterId || !wager.acceptedAt || rule.effectiveFrom > wager.acceptedAt || rule.effectiveTo && rule.effectiveTo <= wager.acceptedAt) fail("ACCEPTED_RULE_APPROVAL_REQUIRED");
  await assertApprovalIdentities(tx, tenantId, ruleApproval);
  if (rule.semanticHash !== evidenceHash({ action: "HOUSE_RULE", name: rule.name, sportKey: rule.sportKey, marketDefinitionKey: rule.marketDefinitionKey, rules: rule.rules, effectiveFrom: rule.effectiveFrom })) fail("RULE_CONTENT_EVIDENCE_MISMATCH");
  if (rule.rules?.taxPolicy !== "NONE") fail("SETTLEMENT_TAX_POLICY_REQUIRED");
  if (rule.rules?.currencyExponent !== 2) fail("ACCEPTED_CURRENCY_EXPONENT_EVIDENCE_REQUIRED");
  if (!Array.isArray(rule.rules?.structures) || !rule.rules.structures.includes("STRAIGHT") || fact.outcome === "VOID" && rule.rules.void !== true) fail("OUTCOME_NOT_ALLOWED_BY_ACCEPTED_RULE");
  const quoteLeg = one(await tx.customerQuoteLegTerms.findMany({ where: { tenantId, playerId: wager.playerId, quoteId: wager.quoteId, quoteKey: wager.quoteId, legIndex: "0" }, take: 2 }), "ORIGINAL_QUOTE_EVIDENCE_REQUIRED");
  if (quoteLeg.eventId !== leg.eventKey || quoteLeg.marketId !== leg.marketKey || quoteLeg.selectionId !== leg.selectionKey || quoteLeg.ruleVersion !== leg.ruleVersion || quoteLeg.evidenceHash !== evidenceHash({ quoteId: wager.quoteId, index: 0, selectionId: quoteLeg.selectionId, snapshotId: quoteLeg.priceSnapshotId, decimalOdds: quoteLeg.decimalOdds, line: quoteLeg.line, ruleVersion: quoteLeg.ruleVersion, ruleHash: rule.semanticHash, currency: wager.currency, currencyExponent: rule.rules.currencyExponent })) fail("ORIGINAL_QUOTE_EVIDENCE_REQUIRED");
  const decision = one(await tx.acceptanceDecision.findMany({ where: { tenantId, wagerId }, take: 2 }), "ACCEPTANCE_EVIDENCE_REQUIRED");
  const price = decision.gateResults?.acceptedPriceEvidence?.[0];
  if (!decision.accepted || decision.inputHash !== wager.termsHash || decision.gateResults?.rejectedParts?.length || decision.gateResults?.acceptedParts?.length !== 1 || decision.gateResults.acceptedParts[0] !== 0 || !price || price.legIndex !== 0 || price.snapshotId !== leg.snapshotId || price.decimalOdds !== leg.decimalOdds || price.line !== leg.line) fail("ACCEPTED_PRICE_EVIDENCE_MISMATCH");
  const commandId = /^combination:([A-Za-z0-9_-]+)$/.exec(wager.idempotencyKey)?.[1];
  if (!commandId) fail("ORIGINAL_CUSTOMER_COMMAND_REQUIRED");
  await tx.$queryRaw`SELECT id FROM "CustomerCommand" WHERE id = ${commandId} AND tenant = ${tenantId} AND player = ${wager.playerId} FOR SHARE`;
  const command = await tx.customerCommand.findFirst({ where: { id: commandId, tenantId, playerId: wager.playerId, type: "WAGER", status: "SUCCEEDED" } });
  if (!command?.result || command.result.wagerId !== wagerId || command.result.receiptId !== wagerId || command.result.state !== "ACCEPTED" || command.result.accepted !== true || command.result.termsHash !== wager.termsHash || command.result.acceptedStakeMinor !== wager.stakeMinor || command.result.potentialReturnMinor !== wager.potentialReturnMinor || command.result.acceptedPartIndexes?.length !== 1 || command.result.acceptedPartIndexes[0] !== 0 || command.result.rejectedPartIndexes?.length || !/^[a-f0-9]{64}$/.test(command.requestHash)) fail("ORIGINAL_CUSTOMER_COMMAND_REQUIRED");
  const receiptPart = command.result.acceptedParts?.[0], receiptPrice = command.result.acceptedPrices?.[0];
  if (command.result.acceptedParts?.length !== 1 || !receiptPart || receiptPart.index !== part.partIndex || receiptPart.key !== part.combinationKey || receiptPart.stakeMinor !== part.stakeMinor || receiptPart.potentialReturnMinor !== part.potentialReturnMinor || receiptPart.decimalOdds !== part.decimalOdds || command.result.acceptedPrices?.length !== 1 || !receiptPrice || receiptPrice.legIndex !== 0 || receiptPrice.selectionId !== leg.selectionKey || receiptPrice.priceSnapshotId !== leg.snapshotId || receiptPrice.decimalOdds !== leg.decimalOdds || receiptPrice.line !== leg.line) fail("ORIGINAL_CUSTOMER_COMMAND_REQUIRED");
  const oldPrice = parseExactDecimal(part.decimalOdds), acceptedPrice = parseExactDecimal(leg.decimalOdds);
  if (oldPrice.numerator * acceptedPrice.denominator !== acceptedPrice.numerator * oldPrice.denominator) fail("ACCEPTED_PRICE_EVIDENCE_MISMATCH");
  const configured = await tx.tenantCurrency.findFirst({ where: { tenantId, status: "ACTIVE", currency: { code: wager.currency } }, include: { currency: true } });
  if (!configured?.currency || configured.currency.code !== wager.currency || !Number.isInteger(configured.currency.exponent) || configured.currency.exponent !== rule.rules.currencyExponent) fail("SETTLEMENT_CURRENCY_EVIDENCE_REQUIRED");
  const accounts = {};
  for (const key2 of ["PLAYER_CASH", "WAGERS_PENDING", "GAMING_REVENUE", "WINNINGS_EXPENSE"]) accounts[key2] = one(await tx.ledgerAccount.findMany({ where: { tenantId, playerId: key2 === "PLAYER_CASH" ? wager.playerId : null, currency: wager.currency, key: key2, status: "ACTIVE" }, take: 2 }), `EXACT_LEDGER_ACCOUNT_REQUIRED:${key2}`);
  await tx.$queryRaw`SELECT id FROM "LedgerAccount" WHERE id = ${accounts.PLAYER_CASH.id} AND tenant = ${tenantId} FOR UPDATE`;
  const balance = await tx.balanceProjection.findFirst({ where: { tenantId, accountId: accounts.PLAYER_CASH.id }, orderBy: { version: "desc" } });
  if (!balance || minor(balance.availableMinor) > minor(balance.postedMinor)) fail("SETTLEMENT_BALANCE_EVIDENCE_REQUIRED");
  minor(balance.pendingMinor);
  await tx.$queryRaw`SELECT id FROM "BalanceProjection" WHERE id = ${balance.id} AND tenant = ${tenantId} FOR UPDATE`;
  const hold = one(await tx.hold.findMany({ where: { tenantId, accountId: accounts.PLAYER_CASH.id, purposeType: "WAGER", purposeId: wagerId }, take: 2 }), "EXACT_CAPTURED_HOLD_REQUIRED");
  if (hold.status !== "CAPTURED" || minor(hold.amountMinor) !== minor(wager.stakeMinor)) fail("EXACT_CAPTURED_HOLD_REQUIRED");
  const stakeJournal = one(await tx.journalTransaction.findMany({ where: { tenantId, correlationId: wagerId, type: "WAGER_STAKE", status: "POSTED" }, take: 2 }), "STAKE_JOURNAL_EVIDENCE_REQUIRED");
  const entries = await tx.journalEntry.findMany({ where: { tenantId, transactionId: stakeJournal.id }, take: 3 });
  if (entries.length !== 2 || !entries.some((entry) => entry.accountId === accounts.PLAYER_CASH.id && entry.side === "DEBIT") || !entries.some((entry) => entry.accountId === accounts.WAGERS_PENDING.id && entry.side === "CREDIT") || entries.some((entry) => entry.currency !== wager.currency || minor(entry.amountMinor) !== minor(wager.stakeMinor))) fail("STAKE_JOURNAL_EVIDENCE_MISMATCH");
  await tx.$queryRaw`SELECT id FROM "ExposurePosition" WHERE tenant = ${tenantId} AND "scopeType" = 'MARKET' AND "scopeId" = ${leg.marketKey} AND currency = ${wager.currency} FOR UPDATE`;
  const allocation = one(await tx.wagerExposureAllocation.findMany({ where: { tenantId, wagerId }, take: 2 }), "EXACT_EXPOSURE_ALLOCATION_REQUIRED");
  const exposure = one(await tx.exposurePosition.findMany({ where: { tenantId, scopeType: "MARKET", scopeId: leg.marketKey, currency: wager.currency }, take: 2 }), "EXACT_EXPOSURE_POSITION_REQUIRED");
  const liability = minor(wager.potentialReturnMinor) - minor(wager.stakeMinor);
  if (allocation.marketId !== leg.marketKey || allocation.status !== "OPEN" || minor(allocation.remainingStakeMinor) !== minor(wager.stakeMinor) || minor(allocation.remainingLiabilityMinor) !== liability || minor(exposure.stakeMinor) < minor(wager.stakeMinor) || minor(exposure.liabilityMinor) < liability) fail("EXPOSURE_CONSERVATION_EVIDENCE_REQUIRED");
  const calculated = settleCombinationPart({ stakeMinor: minor(part.stakeMinor), acceptedPotentialReturnMinor: minor(part.potentialReturnMinor), stakeReturned: true, legs: [{ decimalOdds: leg.decimalOdds, outcome: fact.outcome }] });
  if (calculated.payoutMinor > minor(wager.maxPayoutMinor)) fail("ACCEPTED_PAYOUT_CAP_EXCEEDED");
  const bundle = { contract: CONTRACT, tenantId, wagerId, playerId: wager.playerId, wagerVersion: wager.version, termsHash: wager.termsHash, quoteLegEvidenceHash: quoteLeg.evidenceHash, partId: part.id, legId: leg.id, commandId: command.id, commandRequestHash: command.requestHash, commandReceiptHash: evidenceHash(command.result), stakeMinor: wager.stakeMinor, potentialReturnMinor: wager.potentialReturnMinor, decimalOdds: leg.decimalOdds, line: leg.line, snapshotId: leg.snapshotId, priceProviderConnectionId: acceptedSnapshot.providerConnectionId, currency: wager.currency, currencyExponent: configured.currency.exponent, eventId: leg.eventKey, marketId: leg.marketKey, selectionId: leg.selectionKey, selectionKey: selection.key, resultVersionId: result.id, resultVersion: result.version, resultHash: result.payloadHash, providerConnectionId: result.providerConnectionId, approvalId: approval.id, gradeId: grade.id, gradeHash: grade.inputHash, marketGradeId: marketGrade.id, marketGradeHash: marketGrade.inputHash, ruleId: rule.id, ruleVersion: leg.ruleVersion, ruleHash: rule.semanticHash, ruleApprovalId: ruleApproval.id, outcome: fact.outcome, payoutMinor: String(calculated.payoutMinor), roundingRule: "DOWN_AT_POSTING", stakeJournalId: stakeJournal.id, stakeEntries: entries.map((entry) => ({ id: entry.id, accountId: entry.accountId, side: entry.side, amountMinor: entry.amountMinor, currency: entry.currency })).sort((a, b) => a.id.localeCompare(b.id)), holdId: hold.id, holdVersion: hold.version, allocationId: allocation.id, allocationVersion: allocation.version, accounts: Object.fromEntries(Object.entries(accounts).map(([key2, row]) => [key2, row.id])) };
  const plan = { state: "READY", contract: CONTRACT, planHash: evidenceHash(bundle), tenantId, wagerId, playerId: wager.playerId, outcome: fact.outcome, stakeMinor: wager.stakeMinor, payoutMinor: String(calculated.payoutMinor), currency: wager.currency, currencyExponent: configured.currency.exponent, resultVersionId: result.id, ruleVersion: leg.ruleVersion, bundle };
  return { plan, wager, part, leg, result, grade, balance, hold, accounts, allocation, exposure };
}
function getFullStraightPlan(prisma, tenantId, actorId, wagerId, session) {
  return serializable2(prisma, async (tx) => {
    assertHumanSession(session, actorId);
    await assertCurrentRiskOperator(tx, tenantId, actorId);
    const plan = (await loadFullStraightPlan(tx, tenantId, wagerId)).plan;
    assertHumanSession(session, actorId);
    return plan;
  });
}
async function settleFullStraight(tx, tenantId, actorId, input, session) {
  assertHumanSession(session, actorId);
  if (!/^[A-Za-z0-9:_-]{8,128}$/.test(input.idempotencyKey) || !/^[a-f0-9]{64}$/.test(input.planHash ?? "")) fail("REVIEWED_SETTLEMENT_PLAN_REQUIRED");
  if (input.expectedActorId !== actorId || input.expectedTenantId !== tenantId) fail("SETTLEMENT_INTENT_SCOPE_CHANGED");
  await assertCurrentRiskOperator(tx, tenantId, actorId);
  return executeFullStraight(tx, tenantId, actorId, input, () => assertHumanSession(session, actorId), "REVIEWED_FULL_STRAIGHT_PLAN");
}
async function settleFullStraightAutomatically(tx, tenantId, wagerId, resultVersionId, guard = () => void 0) {
  const idempotencyKey = automaticSettlementKey(wagerId, resultVersionId);
  await lockWagerForSettlement(tx, tenantId, wagerId);
  const prior = await tx.settlement.findFirst({ where: { tenantId, inputHash: idempotencyKey } });
  let planHash;
  if (prior) planHash = (await tx.settlementLine.findFirst({ where: { tenantId, settlementId: prior.id } }))?.trace?.planHash;
  else {
    const plan = (await loadFullStraightPlan(tx, tenantId, wagerId)).plan;
    if (plan.resultVersionId !== resultVersionId) fail("STALE_SETTLEMENT_REQUEST");
    planHash = plan.planHash;
  }
  return executeFullStraight(tx, tenantId, AUTOMATIC_SETTLEMENT_ACTOR, { wagerId, idempotencyKey, planHash }, guard, "APPROVED_RESULT_AUTOMATIC");
}
async function executeFullStraight(tx, tenantId, actorId, input, guard, reason) {
  await lockWagerForSettlement(tx, tenantId, input.wagerId);
  const wager = await tx.wager.findFirst({ where: { id: input.wagerId, tenantId } });
  if (!wager?.playerId) fail("SETTLEMENT_PLAYER_SCOPE_MISMATCH");
  await tx.$queryRaw`SELECT id FROM "Player" WHERE id = ${wager.playerId} AND tenant = ${tenantId} FOR SHARE`;
  if (!await tx.player.findFirst({ where: { id: wager.playerId, tenantId } })) fail("SETTLEMENT_PLAYER_SCOPE_MISMATCH");
  const requestHash = evidenceHash({ contract: CONTRACT, tenantId, actorId, wagerId: input.wagerId, planHash: input.planHash, idempotencyKey: input.idempotencyKey });
  const prior = await tx.settlement.findFirst({ where: { tenantId, inputHash: input.idempotencyKey } });
  if (prior) {
    const line = one(await tx.settlementLine.findMany({ where: { tenantId, settlementId: prior.id }, take: 2 }), "ORIGINAL_SETTLEMENT_RECEIPT_REQUIRED");
    if (prior.wagerId !== input.wagerId || line.trace?.contract !== CONTRACT || line.trace?.requestHash !== requestHash || line.trace?.planHash !== input.planHash) fail("SETTLEMENT_IDEMPOTENCY_CONFLICT");
    const bundle = line.trace.bundle;
    if (!bundle || evidenceHash(bundle) !== input.planHash || bundle.tenantId !== tenantId || bundle.wagerId !== input.wagerId || bundle.playerId !== wager.playerId || bundle.termsHash !== wager.termsHash || bundle.stakeMinor !== wager.stakeMinor || bundle.currency !== wager.currency || bundle.payoutMinor !== prior.payoutMinor || bundle.payoutMinor !== line.amountMinor || bundle.resultVersionId !== prior.resultVersionId || bundle.outcome !== prior.outcome || line.trace.capturedHoldId !== bundle.holdId) fail("ORIGINAL_SETTLEMENT_RECEIPT_REQUIRED");
    if (!await tx.journalTransaction.findFirst({ where: { id: prior.journalTransactionId, tenantId, status: "POSTED", correlationId: input.wagerId, idempotencyKey: `full-straight:${input.idempotencyKey}` } })) fail("ORIGINAL_SETTLEMENT_RECEIPT_REQUIRED");
    const originalCommand = await tx.customerCommand.findFirst({ where: { id: bundle.commandId, tenantId, playerId: wager.playerId, type: "WAGER", status: "SUCCEEDED", requestHash: bundle.commandRequestHash } });
    if (!originalCommand || evidenceHash(originalCommand.result) !== bundle.commandReceiptHash) fail("ORIGINAL_SETTLEMENT_RECEIPT_SCOPE_REQUIRED");
    for (const [key2, accountId] of Object.entries(bundle.accounts)) if (!await tx.ledgerAccount.findFirst({ where: { id: accountId, tenantId, currency: bundle.currency, key: key2, playerId: key2 === "PLAYER_CASH" ? wager.playerId : null } })) fail("ORIGINAL_SETTLEMENT_RECEIPT_SCOPE_REQUIRED");
    const originalJournal = settlementJournal({ idempotencyKey: `full-straight:${input.idempotencyKey}`, stake: minor(bundle.stakeMinor), payout: minor(bundle.payoutMinor), currency: bundle.currency, pendingAccountId: bundle.accounts.WAGERS_PENDING, cashAccountId: bundle.accounts.PLAYER_CASH, revenueAccountId: bundle.accounts.GAMING_REVENUE, winningsExpenseAccountId: bundle.accounts.WINNINGS_EXPENSE });
    const originalEntries = await tx.journalEntry.findMany({ where: { tenantId, transactionId: prior.journalTransactionId }, take: originalJournal.entries.length + 1 });
    const signature = (entry) => `${entry.accountId}:${entry.side}:${entry.currency}:${entry.amountMinor ?? String(entry.amount)}`;
    if (evidenceHash(originalEntries.map(signature).sort()) !== evidenceHash(originalJournal.entries.map(signature).sort())) fail("ORIGINAL_SETTLEMENT_RECEIPT_REQUIRED");
    guard();
    return prior.id;
  }
  const data = await loadFullStraightPlan(tx, tenantId, input.wagerId), { plan, accounts, balance } = data;
  if (plan.planHash !== input.planHash) fail("STALE_SETTLEMENT_PLAN");
  const journal = settlementJournal({ idempotencyKey: `full-straight:${input.idempotencyKey}`, stake: minor(plan.stakeMinor), payout: minor(plan.payoutMinor), currency: plan.currency, pendingAccountId: accounts.WAGERS_PENDING.id, cashAccountId: accounts.PLAYER_CASH.id, revenueAccountId: accounts.GAMING_REVENUE.id, winningsExpenseAccountId: accounts.WINNINGS_EXPENSE.id });
  if (await tx.journalTransaction.findFirst({ where: { tenantId, idempotencyKey: journal.idempotencyKey } })) fail("ORIGINAL_SETTLEMENT_RECEIPT_REQUIRED");
  const now = /* @__PURE__ */ new Date();
  const run = await tx.settlementRun.create({ data: { tenantId, triggerType: "RESULT_APPROVED", resultVersionId: plan.resultVersionId, inputHash: requestHash, status: "RUNNING", wagersConsidered: 1, wagersSettled: 0, startedAt: now } });
  guard();
  const posted = await postJournal(tx, tenantId, journal, input.wagerId);
  await tx.balanceProjection.create({ data: { tenantId, accountId: accounts.PLAYER_CASH.id, postedMinor: String(minor(balance.postedMinor) + minor(plan.payoutMinor)), availableMinor: String(minor(balance.availableMinor) + minor(plan.payoutMinor)), pendingMinor: balance.pendingMinor, version: balance.version + 1, asOf: now } });
  const settlement = await tx.settlement.create({ data: { tenantId, wagerId: input.wagerId, resultVersionId: plan.resultVersionId, settlementRunId: run.id, version: 1, outcome: plan.outcome, grossPayoutMinor: plan.payoutMinor, payoutMinor: plan.payoutMinor, taxMinor: "0", inputHash: input.idempotencyKey, journalTransactionId: posted.id } });
  await tx.settlementLine.create({ data: { tenantId, settlementId: settlement.id, wagerPartId: data.part.id, wagerLegId: data.leg.id, lineType: plan.outcome === "LOSS" ? "LOSS" : plan.outcome === "VOID" ? "STAKE_RETURN" : "PROFIT", amountMinor: plan.payoutMinor, unroundedValue: `${plan.payoutMinor}.000000`, scale: 6, roundingRule: "DOWN_AT_POSTING", residualMinor: "0", trace: { contract: CONTRACT, requestHash, planHash: plan.planHash, bundle: plan.bundle, capturedHoldId: data.hold.id, grades: [{ legId: data.leg.id, gradeId: data.grade.id, outcome: plan.outcome }] } } });
  const changed = await tx.wager.updateMany({ where: { id: input.wagerId, tenantId, version: data.wager.version, status: data.wager.status }, data: { status: "SETTLED", version: { increment: 1 } } });
  if (changed.count !== 1) fail("STALE_WAGER_STATE");
  await tx.wagerPart.update({ where: { id: data.part.id }, data: { status: "SETTLED", settlementId: settlement.id, gradeSummary: { outcome: plan.outcome, payoutMinor: plan.payoutMinor, resultVersionId: plan.resultVersionId, ruleVersion: plan.ruleVersion } } });
  const closedStake = minor(data.allocation.remainingStakeMinor), closedLiability = minor(data.allocation.remainingLiabilityMinor);
  const closed = await tx.wagerExposureAllocation.updateMany({ where: { id: data.allocation.id, tenantId, wagerId: input.wagerId, version: data.allocation.version, status: "OPEN" }, data: { remainingStakeMinor: "0", remainingLiabilityMinor: "0", status: "CLOSED", version: { increment: 1 } } });
  if (closed.count !== 1) fail("STALE_EXPOSURE_ALLOCATION");
  await tx.exposurePosition.update({ where: { id: data.exposure.id }, data: { stakeMinor: String(minor(data.exposure.stakeMinor) - closedStake), liabilityMinor: String(minor(data.exposure.liabilityMinor) - closedLiability), version: { increment: 1 }, asOf: now } });
  await tx.settlementRun.update({ where: { id: run.id }, data: { status: "COMPLETED", wagersSettled: 1, completedAt: now } });
  await appendAudit(tx, tenantId, actorId, "wager.settled_full", "Wager", input.wagerId, reason, { settlementId: settlement.id, requestHash, planHash: plan.planHash, resultVersionId: plan.resultVersionId, payoutMinor: plan.payoutMinor });
  guard();
  return settlement.id;
}
var assertHumanSession, CONTRACT, fail, minor, one, AUTOMATIC_SETTLEMENT_ACTOR, automaticSettlementKey;
var init_full_straight = __esm({
  "features/sportsbook/settlement/full-straight.ts"() {
    "use strict";
    init_sportsbook();
    init_engine();
    init_combination();
    init_ledger();
    init_result_facts();
    init_result_approval();
    init_session_assurance();
    assertHumanSession = (session, actorId) => {
      if (session?.itemId !== actorId || !hasOperatorMfaAssurance(session)) fail("SETTLEMENT_SESSION_ASSURANCE_REQUIRED");
    };
    CONTRACT = "openfront.full-straight.initial.v1";
    fail = (reason) => {
      throw new Error(reason);
    };
    minor = (value) => typeof value === "string" && /^\d{1,24}$/.test(value) ? BigInt(value) : fail("INVALID_SETTLEMENT_MONEY");
    one = (rows, reason) => rows.length === 1 ? rows[0] : fail(reason);
    AUTOMATIC_SETTLEMENT_ACTOR = "sportsbook-worker";
    automaticSettlementKey = (wagerId, resultVersionId) => `auto:${wagerId}:${resultVersionId}`;
  }
});

// features/sportsbook/settlement/settlement-request.ts
var settlement_request_exports = {};
__export(settlement_request_exports, {
  handleSettlementRequested: () => handleSettlementRequested
});
async function handleSettlementRequested(prisma, tenantId, payload, fence) {
  const resultVersionId = typeof payload?.resultVersionId === "string" ? payload.resultVersionId : "";
  if (!resultVersionId) throw new Error("SETTLEMENT_REQUEST_RESULT_REQUIRED");
  const result = await prisma.resultVersion.findFirst({ where: { id: resultVersionId, tenantId } });
  const outcome = { resultVersionId, graded: 0, settled: [], skipped: [] };
  if (!result?.eventId || result.status !== "APPROVED") {
    outcome.skipped.push({ id: resultVersionId, reason: `RESULT_${String(result?.status ?? "MISSING")}` });
    return outcome;
  }
  const selections = await prisma.selection.findMany({ where: { tenantId, market: { eventId: result.eventId } }, select: { id: true, marketId: true }, orderBy: { id: "asc" } });
  for (const selection of selections) {
    try {
      await prisma.$transaction(async (tx) => {
        await fence(tx);
        await gradeSelectionFromApprovedResult(tx, tenantId, AUTOMATIC_SETTLEMENT_ACTOR, { marketId: selection.marketId, selectionId: selection.id, resultVersionId, reason: "Approved result graded by the settlement worker" });
      });
      outcome.graded++;
    } catch (error) {
      const reason = reasonOf(error);
      if (isTransient(reason)) throw error;
      outcome.skipped.push({ id: selection.id, reason });
    }
  }
  const legs = await prisma.wagerLeg.findMany({ where: { tenantId, eventKey: result.eventId }, select: { wagerId: true } });
  const wagerIds = [...new Set(legs.map((leg) => String(leg.wagerId ?? "")).filter(Boolean))];
  const open = await prisma.wager.findMany({ where: { tenantId, id: { in: wagerIds }, structure: "STRAIGHT", status: { in: ["ACCEPTED", "OPEN", "GRADED"] } }, select: { id: true }, orderBy: { id: "asc" } });
  for (const wager of open) {
    try {
      const settlementId = await serializable2(prisma, async (tx) => {
        await fence(tx);
        return settleFullStraightAutomatically(tx, tenantId, wager.id, resultVersionId);
      });
      outcome.settled.push(String(settlementId));
    } catch (error) {
      const reason = reasonOf(error);
      if (isTransient(reason)) throw error;
      outcome.skipped.push({ id: wager.id, reason });
    }
  }
  return outcome;
}
var reasonOf, isTransient;
var init_settlement_request = __esm({
  "features/sportsbook/settlement/settlement-request.ts"() {
    "use strict";
    init_sportsbook();
    init_full_straight();
    reasonOf = (error) => error instanceof Error ? error.message : "UNKNOWN";
    isTransient = (reason) => /LEASE|lease|could not serialize|deadlock|P2034|ECONN|timeout/i.test(reason);
  }
});

// features/keystone/mutations/sportsbook.ts
async function lockWagerForSettlement(tx, tenantId, wagerId) {
  const rows = await tx.$queryRaw`SELECT id FROM "Wager" WHERE id = ${wagerId} AND tenant = ${tenantId} FOR UPDATE`;
  if (!rows.length) throw new Error("Not found");
}
async function assertCurrentSettlement(tx, tenantId, wagerId, settlementId) {
  const current = await tx.settlement.findFirst({ where: { tenantId, wagerId }, orderBy: { version: "desc" } });
  if (!current || current.id !== settlementId) throw new Error("STALE_SETTLEMENT_CORRECTION");
  return current;
}
async function gradeSelectionFromApprovedResult(tx, tenantId, actorId, a) {
  await tx.$queryRaw`SELECT id FROM "Selection" WHERE id = ${a.selectionId} AND tenant = ${tenantId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "ResultVersion" WHERE id = ${a.resultVersionId} AND tenant = ${tenantId} FOR UPDATE`;
  const selection = await tx.selection.findFirst({ where: { id: a.selectionId, tenantId }, include: { market: true } }), result = await tx.resultVersion.findFirst({ where: { id: a.resultVersionId, tenantId, status: "APPROVED" } });
  if (!selection?.market || !result || selection.market.id !== a.marketId || selection.market.eventId !== result.eventId) throw new Error("UNAPPROVED_OR_MISMATCHED_RESULT");
  const fact = resolveCanonicalSelectionFact(result.payload, result.eventId, selection.market.id, selection.key);
  if (!fact) throw new Error("CANONICAL_SELECTION_RESULT_REQUIRED");
  const now = /* @__PURE__ */ new Date(), rule = await activeHouseRule(tx, tenantId, selection.market, now);
  if (!rule) throw new Error("APPROVED_HOUSE_RULE_REQUIRED");
  const ruleBody = rule.rules ?? {};
  if (fact.outcome === "DEAD_HEAT" && ruleBody.deadHeat !== true || fact.outcome === "PUSH" && ruleBody.push !== true || fact.outcome === "VOID" && ruleBody.void !== true) throw new Error("OUTCOME_NOT_ALLOWED_BY_HOUSE_RULE");
  const ruleVersion = `${rule.name}@${rule.version}`, inputHash = evidenceHash({ marketId: selection.market.id, selectionId: selection.id, resultVersionId: result.id, outcome: fact.outcome, factorNumerator: fact.factorNumerator ?? null, factorDenominator: fact.factorDenominator ?? null, ruleVersion, ruleHash: rule.semanticHash, resultHash: result.payloadHash });
  const prior = await tx.marketGrade.findFirst({ where: { tenantId, inputHash } });
  if (prior) return prior.id;
  const grade = await tx.marketGrade.create({ data: { tenantId, marketId: selection.market.id, resultVersionId: result.id, ruleVersion, outcome: fact.outcome, factorNumerator: fact.factorNumerator ?? "", factorDenominator: fact.factorDenominator ?? "", trace: { selectionId: selection.id, selectionKey: selection.key, reason: a.reason, resultHash: result.payloadHash, factHash: evidenceHash(fact), ruleId: rule.id, ruleHash: rule.semanticHash }, inputHash } });
  const legs = await tx.wagerLeg.findMany({ where: { tenantId, marketKey: selection.market.id, selectionKey: selection.id } });
  const legGradeRows = (gradeId, rows) => rows.map((leg) => ({ tenantId, wagerLegId: leg.id, marketGradeId: gradeId, outcome: fact.outcome, factorNumerator: fact.factorNumerator ?? "", factorDenominator: fact.factorDenominator ?? "", inputHash: evidenceHash({ gradeId, legId: leg.id, selectionId: selection.id }) }));
  const sameRuleLegs = legs.filter((leg) => leg.ruleVersion === ruleVersion);
  if (sameRuleLegs.length) await tx.legGrade.createMany({ data: legGradeRows(grade.id, sameRuleLegs) });
  const reviewRequiredLegIds = [];
  for (const accepted of [...new Set(legs.filter((leg) => leg.ruleVersion !== ruleVersion).map((leg) => String(leg.ruleVersion ?? "")))]) {
    const acceptedLegs = legs.filter((leg) => String(leg.ruleVersion ?? "") === accepted), match = /^(.+)@(\d+)$/.exec(accepted), acceptedRule = match ? await tx.houseRuleVersion.findFirst({ where: { tenantId, name: match[1], version: Number(match[2]) } }) : null, acceptedBody = acceptedRule?.rules ?? {};
    if (!acceptedRule || !await approvedHouseRuleEvidence(tx, tenantId, acceptedRule) || fact.outcome === "DEAD_HEAT" && acceptedBody.deadHeat !== true || fact.outcome === "PUSH" && acceptedBody.push !== true || fact.outcome === "VOID" && acceptedBody.void !== true) {
      reviewRequiredLegIds.push(...acceptedLegs.map((leg) => leg.id));
      continue;
    }
    const acceptedInputHash = evidenceHash({ marketId: selection.market.id, selectionId: selection.id, resultVersionId: result.id, outcome: fact.outcome, factorNumerator: fact.factorNumerator ?? null, factorDenominator: fact.factorDenominator ?? null, ruleVersion: accepted, ruleHash: acceptedRule.semanticHash, resultHash: result.payloadHash });
    if (await tx.marketGrade.findFirst({ where: { tenantId, inputHash: acceptedInputHash } })) continue;
    const acceptedGrade = await tx.marketGrade.create({ data: { tenantId, marketId: selection.market.id, resultVersionId: result.id, ruleVersion: accepted, outcome: fact.outcome, factorNumerator: fact.factorNumerator ?? "", factorDenominator: fact.factorDenominator ?? "", trace: { selectionId: selection.id, selectionKey: selection.key, reason: a.reason, resultHash: result.payloadHash, factHash: evidenceHash(fact), ruleId: acceptedRule.id, ruleHash: acceptedRule.semanticHash }, inputHash: acceptedInputHash } });
    await tx.legGrade.createMany({ data: legGradeRows(acceptedGrade.id, acceptedLegs) });
  }
  if (reviewRequiredLegIds.length) await appendAudit(tx, tenantId, actorId, "selection.grade_review_required", "Selection", selection.id, "ACCEPTED_RULE_UNRESOLVED", { resultVersionId: result.id, legIds: reviewRequiredLegIds });
  const selections = await tx.selection.findMany({ where: { tenantId, marketId: selection.market.id }, select: { id: true } }), grades = await tx.marketGrade.findMany({ where: { tenantId, marketId: selection.market.id, resultVersionId: result.id }, select: { trace: true } }), gradedIds = new Set(grades.map((item) => String(item.trace?.selectionId ?? ""))), complete = selections.length > 0 && selections.every((item) => gradedIds.has(item.id));
  if (complete) assertMarketTransition(selection.market.status, "GRADED");
  await tx.market.update({ where: { id: selection.market.id }, data: { status: complete ? "GRADED" : selection.market.status === "OPEN" ? "SUSPENDED" : selection.market.status, version: { increment: 1 } } });
  await appendAudit(tx, tenantId, actorId, "selection.graded", "Selection", selection.id, a.reason, { gradeId: grade.id, marketId: selection.market.id, resultVersionId: result.id, outcome: fact.outcome, ruleVersion, inputHash, complete });
  return grade.id;
}
var import_node_crypto6, import_node_crypto7, graphql, requireUnscopedCapability, requireTenant, serializable2, decimalOddsFromAmounts, limitPeriodStart, stakeLimitFacts, journalEntryFingerprint, postJournal, appendAudit, rejectApprovedResultVersion, requireScopedPlayer, parseObject, positiveMoney, roleCapabilityKeys, parseRoleCapabilities, accountMap, sportsbookTypeDefs, sportsbookResolvers;
var init_sportsbook = __esm({
  "features/keystone/mutations/sportsbook.ts"() {
    "use strict";
    init_lionbet_onboarding_defaults();
    import_node_crypto6 = require("node:crypto");
    init_tenant_scope();
    init_engine();
    init_ledger();
    init_onboarding();
    init_trading_eligibility();
    init_onboarding_catalog();
    init_promotions();
    init_limit_enforcement();
    init_acceptance_gates();
    init_auth();
    init_idempotency();
    init_transaction();
    init_result_facts();
    init_ledger_reconciliation();
    init_session_assurance();
    init_trading_eligibility();
    init_store_logo();
    init_house_rules();
    init_result_approval();
    import_node_crypto7 = require("node:crypto");
    init_mail();
    init_approval_control();
    init_setting_policy();
    init_zoned_time();
    graphql = String.raw;
    requireUnscopedCapability = async (context, capability) => {
      const itemId = context.session?.itemId;
      if (!itemId || !hasOperatorMfaAssurance(context.session)) throw new Error("Not found");
      const user = await context.prisma.user.findUnique({ where: { id: itemId }, include: { role: true } });
      if (!user?.role?.[capability]) throw new Error("Not found");
      return user;
    };
    requireTenant = async (context, capability = "canManageSportsbook") => {
      const isTrustedInternal = Boolean(context.trustedTenantId && context.trustedActorId && context.trustedCapabilities?.includes(capability));
      if (isTrustedInternal) return context.trustedTenantId;
      const user = await requireUnscopedCapability(context, capability);
      if (!user.tenantId) throw new Error("Not found");
      return user.tenantId;
    };
    serializable2 = async (prisma, fn) => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await prisma.$transaction(fn, { isolationLevel: "Serializable" });
        } catch (error) {
          if (attempt >= 7 || !isRetryableTransactionError(error)) throw error;
          await transactionBackoff(attempt);
        }
      }
    };
    decimalOddsFromAmounts = (gross, stake) => {
      if (stake <= 0n) throw new Error("INVALID_STAKE");
      const scaled = gross * 1000000n / stake;
      return `${scaled / 1000000n}.${String(scaled % 1000000n).padStart(6, "0")}`;
    };
    limitPeriodStart = (period, now) => new Date(now.getTime() - (period === "DAILY" ? 1 : period === "WEEKLY" ? 7 : 30) * 864e5);
    stakeLimitFacts = async (tx, tenantId, playerId, now, currency) => {
      const limits = (await tx.playerLimit.findMany({ where: { tenantId, playerId, type: "STAKE", effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] } })).filter((limit) => !limit.currency || limit.currency === currency);
      let selected = null;
      for (const limit of limits) {
        const wagers = await tx.wager.findMany({ where: { tenantId, playerId, currency, status: { not: "REJECTED" }, createdAt: { gte: limitPeriodStart(limit.period ?? "DAILY", now) } }, select: { stakeMinor: true } });
        const wageredInPeriod = wagers.reduce((sum, wager) => sum + BigInt(wager.stakeMinor), 0n), periodLimit = BigInt(limit.amountMinor), remaining = periodLimit - wageredInPeriod;
        if (!selected || remaining < selected.remaining) selected = { periodLimit, wageredInPeriod, remaining };
      }
      return selected;
    };
    journalEntryFingerprint = (rows) => rows.map((e) => `${e.accountId}|${e.side}|${e.amountMinor ?? String(e.amount)}|${e.currency}`).sort().join("\n");
    postJournal = async (tx, tenantId, journal, correlationId) => {
      validateJournal(journal);
      const reversalOfId = journal.reversalOf ? (await tx.journalTransaction.findFirst({ where: { tenantId, idempotencyKey: journal.reversalOf } }))?.id ?? null : null;
      const prior = await tx.journalTransaction.findFirst({ where: { tenantId, idempotencyKey: journal.idempotencyKey } });
      if (prior) {
        const priorEntries = await tx.journalEntry.findMany({ where: { tenantId, transactionId: prior.id } });
        if (prior.type !== journal.type || prior.correlationId !== correlationId || (prior.reversalOfId ?? null) !== reversalOfId || journalEntryFingerprint(priorEntries) !== journalEntryFingerprint(journal.entries)) throw new Error("JOURNAL_IDEMPOTENCY_CONFLICT");
        return { ...prior, replayed: true };
      }
      const posted = await tx.journalTransaction.create({ data: { tenantId, type: journal.type, idempotencyKey: journal.idempotencyKey, correlationId, status: "POSTED", effectiveAt: /* @__PURE__ */ new Date(), reversalOfId } });
      await tx.journalEntry.createMany({ data: journal.entries.map((e) => ({ tenantId, transactionId: posted.id, accountId: e.accountId, side: e.side, amountMinor: String(e.amount), currency: e.currency })) });
      return posted;
    };
    appendAudit = async (tx, tenantId, actorId, action, targetType, targetId, reason, payload) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}))`;
      const previous = await tx.auditEvent.findFirst({ where: { tenantId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
      const payloadHash = evidenceHash(payload);
      const hash = evidenceHash({ tenantId, previousHash: previous?.hash ?? "", actorId, action, targetType, targetId, reason, payloadHash });
      return tx.auditEvent.create({ data: { tenantId, actorId, action, targetType, targetId, reason, payloadHash, previousHash: previous?.hash ?? "", hash } });
    };
    rejectApprovedResultVersion = async (tx, tenantId, actorId, approval, reason) => {
      const recorded = approval.requestPayload?.resultVersionId;
      const candidates = await tx.resultVersion.findMany({ where: { tenantId, status: "PENDING", ...recorded ? { id: String(recorded) } : {} } });
      const result = candidates.find((item) => {
        try {
          return resultApprovalHash(item) === approval.payloadHash;
        } catch {
          return false;
        }
      });
      if (!result) return;
      const updated = await tx.resultVersion.updateMany({ where: { id: result.id, tenantId, status: "PENDING" }, data: { status: "REJECTED" } });
      if (updated.count === 1) await appendAudit(tx, tenantId, actorId, "result.rejected", "ResultVersion", result.id, reason, { approvalId: approval.id, payloadHash: approval.payloadHash });
    };
    requireScopedPlayer = async (tx, tenantId, playerId) => {
      const player = await tx.player.findFirst({ where: { id: playerId, tenantId } });
      if (!player) throw new Error("Not found");
      return player;
    };
    parseObject = (value, label) => {
      try {
        const parsed = JSON.parse(value);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
        return parsed;
      } catch {
        throw new Error(`INVALID_${label}`);
      }
    };
    positiveMoney = (value, label) => {
      if (!/^\d+$/.test(value) || BigInt(value) <= 0n) throw new Error(`INVALID_${label}`);
      return value;
    };
    roleCapabilityKeys = ["canAccessDashboard", "canManageOnboarding", "canManageSportsbook", "canTrade", "canManageRisk", "canManageCompliance", "canManageAml", "canManageMarketing", "canReadOperations", "canManageFinance", "canManageIntegrations", "canApproveSensitiveActions", "canReadAudit", "canManageRoles", "canManagePeople"];
    parseRoleCapabilities = (raw) => {
      let value;
      try {
        value = JSON.parse(raw);
      } catch {
        throw new Error("INVALID_CAPABILITIES");
      }
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_CAPABILITIES");
      const input = value, result = {};
      for (const key2 of Object.keys(input)) {
        if (!roleCapabilityKeys.includes(key2) || typeof input[key2] !== "boolean") throw new Error("INVALID_CAPABILITIES");
        result[key2] = input[key2];
      }
      return result;
    };
    accountMap = async (tx, tenantId, playerId, currency) => {
      const rows = await tx.ledgerAccount.findMany({ where: { tenantId, currency, OR: [{ playerId }, { key: { in: ["WAGERS_PENDING", "GAMING_REVENUE", "WINNINGS_EXPENSE", "PAYMENT_CLEARING"] } }] } });
      const map = Object.fromEntries(rows.map((a) => [a.key, a]));
      for (const key2 of ["PLAYER_CASH", "WAGERS_PENDING", "GAMING_REVENUE", "WINNINGS_EXPENSE", "PAYMENT_CLEARING"]) if (!map[key2]) throw new Error(`MISSING_LEDGER_ACCOUNT:${key2}`);
      return map;
    };
    sportsbookTypeDefs = graphql`
  type WagerCommandResult { accepted: Boolean!, wagerId: ID, rejectionCode: String, termsHash: String!, potentialReturnMinor: String! }
  type OnboardingPreview { version: String!, fixtureHash: String!, payload: String! }
  extend type Mutation {
    previewSportsbookOnboarding(slug:String!,operatorName:String!,brandName:String!,domain:String!,currency:String!,currencyExponent:Int!,jurisdictionCode:String!,timezone:String!): OnboardingPreview!
    acceptStraightWager(quoteId:ID!,idempotencyKey:String!): WagerCommandResult!
    applySportsbookOnboarding(slug:String!,operatorName:String!,brandName:String!,domain:String!,currency:String!,currencyExponent:Int!,jurisdictionCode:String!,timezone:String!): OnboardingPreview!
    createCatalogEvent(competitionId:ID!,externalKey:String!,name:String!,startAt:String!,marketDefinition:String!,selections:String!): ID!
    setMarketPrices(marketId:ID!,prices:String!,line:String): Int!
    setMarketStatus(marketId:ID!,status:String!,reason:String!,expectedVersion:Int!,expectedStatus:String!): Boolean!
    hideEvent(eventId:ID!,reason:String!): Boolean!
    enterEventResult(eventId:ID!,payload:String!): ID!
    requestResultApproval(resultVersionId:ID!,reason:String!): ID!
    withdrawResultVersion(resultVersionId:ID!,reason:String!): Boolean!
    approveResultVersion(resultVersionId:ID!,approvalId:ID!,reason:String!): Boolean!
    suspendMarket(marketId:ID!,reason:String!): Boolean!
    gradeMarket(marketId:ID!,resultVersionId:ID!,outcome:String!,factorNumerator:String,factorDenominator:String,ruleVersion:String!,reason:String!): ID!
    gradeMarketSelection(marketId:ID!,selectionId:ID!,resultVersionId:ID!,reason:String!): ID!
    createRiskLimit(profileId:ID!,scopeType:String!,scopeId:String!,maxStakeMinor:String!,maxPayoutMinor:String!,maxLiabilityMinor:String!,currency:String!): ID!
    openWagerInvestigation(wagerId:ID!,category:String!,reason:String!): ID!
    setResponsibleGamingLimit(playerId:ID!,type:String!,period:String!,amountMinor:String!,currency:String!): ID!
    selfExclude(playerId:ID!,scope:String!,endsAt:String): ID!
    openVerificationCase(playerId:ID!,type:String!,evidenceReference:String!): ID!
    decideVerificationCase(caseId:ID!,decision:String!,reason:String!): Boolean!
    reviewAMLCase(playerId:ID!,status:String!,riskBand:String!,reason:String!): ID!
    settleWager(wagerId:ID!,resultVersionId:ID!,outcome:String!,factorNumerator:String,factorDenominator:String,idempotencyKey:String!): ID!
    requestResettlementApproval(settlementId:ID!,resultVersionId:ID!,outcome:String!,factorNumerator:String,factorDenominator:String,reason:String!): ID!
    resettleWager(settlementId:ID!,resultVersionId:ID!,outcome:String!,factorNumerator:String,factorDenominator:String,idempotencyKey:String!,approvalId:ID!): ID!
    runReconciliation(type:String!,windowFrom:String!,windowTo:String!): ID!
    openOperationalIncident(severity:String!,title:String!,evidence:String!): ID!
    setIncidentStatus(incidentId:ID!,status:String!,reason:String!): Boolean!
    generateComplianceReport(type:String!,periodStart:String!,periodEnd:String!): ID!
    requestSettingChange(key:String!,value:String!,reason:String!): ID!
    applyApprovedSetting(approvalId:ID!,key:String!,value:String!): ID!
    bootstrapIndependentApprover(name:String!,email:String!,password:String!): ID!
    requestRoleDefinition(name:String!,capabilities:String!,reason:String!): ID!
    applyApprovedRoleDefinition(approvalId:ID!,name:String!,capabilities:String!): ID!
    requestRoleGrant(userId:ID!,roleId:ID!,reason:String!): ID!
    applyApprovedRoleGrant(approvalId:ID!,userId:ID!,roleId:ID!): ID!
    requestRoleRevocation(userId:ID!,reason:String!): ID!
    applyApprovedRoleRevocation(approvalId:ID!,userId:ID!,roleId:ID!): ID!
    requestOperatorAdmission(name:String!,email:String!,roleId:ID!,reason:String!): ID!
    applyApprovedOperatorAdmission(approvalId:ID!,name:String!,email:String!,roleId:ID!): ID!
    requestSensitiveApproval(action:String!,payloadHash:String!,reason:String!): ID!
    decideSensitiveApproval(approvalId:ID!,approve:Boolean!,reason:String!,payloadHash:String): Boolean!
    dismissOperatorOnboarding: String!
  }
`;
    sportsbookResolvers = {
      Mutation: {
        applySportsbookOnboarding: async (_root, args, context) => {
          await requireUnscopedCapability(context, "canManageOnboarding");
          if (typeof args.timezone !== "string" || !validTimeZone(args.timezone)) throw new Error("INVALID_TIMEZONE");
          const fixture = buildOnboardingFixture(args);
          assertOnboardingCatalog();
          const applied = await serializable2(context.prisma, async (tx) => {
            await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${context.session.itemId} FOR UPDATE`;
            const actor = await tx.user.findUnique({ where: { id: context.session.itemId }, include: { role: true } });
            if (!actor?.role?.canManageOnboarding || !actor.operatorMfaEnabled) throw new Error("Not found");
            if (actor.role.tenantId && actor.role.tenantId !== actor.tenantId) throw new Error("ONBOARDING_ROLE_TENANT_MISMATCH");
            const existingTenant = await tx.tenant.findUnique({ where: { slug: args.slug } });
            if (actor.tenantId) {
              if (!existingTenant || existingTenant.id !== actor.tenantId) throw new Error("ONBOARDING_TENANT_MISMATCH");
            } else if (existingTenant) throw new Error("ONBOARDING_SLUG_UNAVAILABLE");
            if (existingTenant) {
              const operatorStage = await tx.onboardingProgress.findFirst({ where: { tenantId: existingTenant.id, stage: "OPERATOR" } }), manifest = operatorStage?.details?.manifest;
              if (!manifest?.fixtureHash) throw new Error("ONBOARDING_SETUP_UNVERIFIABLE");
              if (manifest.fixtureHash !== fixture.fixtureHash) throw new Error("ONBOARDING_CONFLICT");
            }
            if (existingTenant && (existingTenant.name !== args.operatorName || existingTenant.defaultTimezone !== args.timezone)) throw new Error("ONBOARDING_CONFLICT");
            const tenant4 = existingTenant ?? await tx.tenant.create({ data: { name: args.operatorName, slug: args.slug, status: "ACTIVE", defaultTimezone: args.timezone } });
            await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenant4.id}, true)`;
            if (!actor.tenantId) {
              const claimed = await tx.$queryRaw`SELECT claim_operator_tenant(${actor.id}, ${tenant4.id}) AS claimed`;
              if (Number(claimed[0]?.claimed) !== 1) throw new Error("ONBOARDING_TENANT_MISMATCH");
            }
            const existingBrand = await tx.brand.findFirst({ where: { tenantId: tenant4.id } });
            if (existingBrand && (existingBrand.domain !== args.domain || existingBrand.name !== args.brandName)) throw new Error("ONBOARDING_CONFLICT");
            const brand = existingBrand ?? await tx.brand.create({ data: { tenantId: tenant4.id, name: args.brandName, domain: args.domain, defaultLocale: "en", logoIcon: DEFAULT_STORE_LOGO_ICON, logoColor: DEFAULT_STORE_LOGO_COLOR, status: "ACTIVE" } });
            const jurisdiction = await tx.jurisdiction.upsert({ where: { code: args.jurisdictionCode }, create: { code: args.jurisdictionCode, authority: "UNCONFIGURED", status: "PENDING" }, update: {} });
            if (!await tx.operatorJurisdiction.findFirst({ where: { tenantId: tenant4.id, jurisdictionId: jurisdiction.id } })) await tx.operatorJurisdiction.create({ data: { tenantId: tenant4.id, jurisdictionId: jurisdiction.id, licenseReference: "EXTERNAL-GATE", policyVersion: "operator-v1", status: "PENDING" } });
            const operatorJurisdiction = await tx.operatorJurisdiction.findFirst({ where: { tenantId: tenant4.id, jurisdictionId: jurisdiction.id } });
            const onboardingUser = await tx.user.update({ where: { id: context.session.itemId }, data: { tenantId: tenant4.id, onboardingStatus: "in_progress" } });
            if (onboardingUser.roleId) await tx.role.updateMany({ where: { id: onboardingUser.roleId, OR: [{ tenantId: null }, { tenantId: tenant4.id }] }, data: { tenantId: tenant4.id } });
            const legalEntity = await tx.legalEntity.findFirst({ where: { tenantId: tenant4.id, registrationReference: "EXTERNAL-GATE" } }) ?? await tx.legalEntity.create({ data: { tenantId: tenant4.id, name: `${args.operatorName} legal entity`, countryCode: "UNCONFIGURED", registrationReference: "EXTERNAL-GATE", status: "PENDING" } });
            const currency = await tx.currencyDefinition.findUnique({ where: { code: args.currency } }) ?? await tx.currencyDefinition.create({ data: { code: args.currency, exponent: args.currencyExponent, name: args.currency, status: "ACTIVE" } });
            if (Number(currency.exponent) !== Number(args.currencyExponent)) throw new Error("CURRENCY_EXPONENT_CONFLICT");
            if (currency.status !== "ACTIVE") throw new Error("CURRENCY_NOT_ACTIVE");
            if (!await tx.tenantCurrency.findFirst({ where: { tenantId: tenant4.id, currencyId: currency.id } })) await tx.tenantCurrency.create({ data: { tenantId: tenant4.id, currencyId: currency.id, depositsEnabled: true, withdrawalsEnabled: true, wageringEnabled: true, defaultForBrand: true, status: "ACTIVE" } });
            if (!await tx.brandLocale.findFirst({ where: { tenantId: tenant4.id, brandId: brand.id, locale: LIONBET_DEFAULT_LOCALE } })) await tx.brandLocale.create({ data: { tenantId: tenant4.id, brandId: brand.id, locale: LIONBET_DEFAULT_LOCALE, language: "en", timezone: args.timezone, termsVersion: "terms-v1", termsContentHash: evidenceHash({ type: "TERMS", version: "terms-v1" }), default: true, status: "ACTIVE" } });
            if (!await tx.operatorChannel.findFirst({ where: { tenantId: tenant4.id, key: "web" } })) await tx.operatorChannel.create({ data: { tenantId: tenant4.id, legalEntityId: legalEntity.id, operatorJurisdictionId: operatorJurisdiction.id, brandId: brand.id, key: "web", type: "WEB", status: "ACTIVE", capabilities: { channel: "web" } } });
            for (const [key2, value, type] of [["currency", args.currency, "STRING"], ["currencyExponent", args.currencyExponent, "INTEGER"], ["houseRules", { ...LIONBET_HOUSE_RULES_CONFIG }, "JSON"], ["maxStakeMinor", "100000", "MONEY"], ["maxPayoutMinor", "1000000", "MONEY"], ["liveDelayMs", 3e3, "INTEGER"], ["minimumAge", 18, "INTEGER"], ["priceChangeConsent", ["EXACT", "ACCEPT_BETTER", "ACCEPT_WITHIN_TOLERANCE"], "JSON"]]) if (!await tx.configValue.findFirst({ where: { tenantId: tenant4.id, key: key2 } })) await tx.configValue.create({ data: { tenantId: tenant4.id, key: key2, value, valueType: type, scopeType: "TENANT", scopeId: tenant4.id, policyVersion: "operator-v1", effectiveFrom: /* @__PURE__ */ new Date() } });
            for (const [key2, valueType, mergeStrategy, description] of [["maxStakeMinor", "MONEY", "MIN", "Maximum accepted stake"], ["maxPayoutMinor", "MONEY", "MIN", "Maximum contractual payout"], ["liveDelayMs", "INTEGER", "MAX", "Minimum live acceptance delay"], ["wagerStructures", "JSON", "DENY_WINS", "Permitted wager structures"], ["minimumAge", "INTEGER", "MAX", "Minimum customer age"]]) if (!await tx.configDefinition.findFirst({ where: { tenantId: tenant4.id, key: key2 } })) await tx.configDefinition.create({ data: { tenantId: tenant4.id, key: key2, valueType, mergeStrategy, allowedScopes: ["TENANT", "JURISDICTION", "BRAND"], validationSchema: {}, secret: false, description } });
            if (!await tx.jurisdictionPolicyVersion.findFirst({ where: { tenantId: tenant4.id, jurisdictionId: jurisdiction.id, version: 1 } })) await tx.jurisdictionPolicyVersion.create({ data: { tenantId: tenant4.id, jurisdictionId: jurisdiction.id, version: 1, authorityCitation: "UNCONFIGURED-EXTERNAL-GATE", policyDocument: { source: "onboarding", productionActivation: false }, effectiveFrom: /* @__PURE__ */ new Date(), status: "DRAFT", evidenceHash: evidenceHash({ jurisdiction: args.jurisdictionCode, source: "onboarding" }) } });
            for (const rule of [{ name: "house-rules", sportKey: "", rules: lionbetDefaultHouseRules(args.currencyExponent) }]) if (!await tx.houseRuleVersion.findFirst({ where: { tenantId: tenant4.id, name: rule.name, version: 1 } })) await tx.houseRuleVersion.create({ data: { tenantId: tenant4.id, name: rule.name, version: 1, sportKey: rule.sportKey, marketDefinitionKey: "", rules: rule.rules, semanticHash: evidenceHash(rule), effectiveFrom: /* @__PURE__ */ new Date(), status: "ACTIVE" } });
            for (const flag of LIONBET_ONBOARDING_FEATURE_FLAGS) if (!await tx.featureFlag.findFirst({ where: { tenantId: tenant4.id, key: flag.key, scopeType: "TENANT", scopeId: tenant4.id } })) await tx.featureFlag.create({ data: { tenantId: tenant4.id, key: flag.key, description: flag.description, enabled: flag.enabled, scopeType: "TENANT", scopeId: tenant4.id, safeDefault: false, ownerId: context.session.itemId } });
            for (const p2 of fixture.providers) if (!await tx.providerConnection.findFirst({ where: { tenantId: tenant4.id, adapterId: p2.adapterId } })) await tx.providerConnection.create({ data: { tenantId: tenant4.id, adapterId: p2.adapterId, adapterVersion: "1.0.0", configReference: `house:${p2.kind}`, capabilities: { kind: p2.kind }, certificationStatus: "INTERNAL", status: "ACTIVE" } });
            await ensureOnboardingCatalogRoots(tx, tenant4.id, args.timezone);
            for (const definition of [{ key: "match-result", name: "Match result", family: "MATCH_RESULT" }, { key: "moneyline", name: "Moneyline", family: "MONEYLINE" }, { key: "spread", name: "Point spread", family: "SPREAD" }, { key: "total", name: "Total", family: "TOTAL" }]) if (!await tx.marketDefinition.findFirst({ where: { tenantId: tenant4.id, key: definition.key, version: 1 } })) await tx.marketDefinition.create({ data: { tenantId: tenant4.id, key: definition.key, name: definition.name, sportKey: "*", parametersSchema: { line: definition.key === "spread" || definition.key === "total" }, gradingRuleFamily: definition.family, allowedPhases: ["PREMATCH", "LIVE"], status: "ACTIVE", version: 1 } });
            if (!await tx.limitProfile.findFirst({ where: { tenantId: tenant4.id, name: "Default limits" } })) await tx.limitProfile.create({ data: { tenantId: tenant4.id, name: "Default limits", version: 1, status: "ACTIVE", effectiveFrom: /* @__PURE__ */ new Date() } });
            if (!await tx.safeguardingAccount.findFirst({ where: { tenantId: tenant4.id, accountReference: "player-funds" } })) await tx.safeguardingAccount.create({ data: { tenantId: tenant4.id, legalEntityId: legalEntity.id, accountReference: "player-funds", classification: "NOT_PROTECTED", currency: args.currency, status: "ACTIVE", disclosureVersion: "disclosure-v1" } });
            for (const policy of [{ recordClass: "AUDIT", days: 2555, mode: "PRESERVE" }, { recordClass: "CUSTOMER_SESSION", days: 30, mode: "DELETE" }, { recordClass: "GEO", days: 30, mode: "TOKENIZE" }]) if (!await tx.retentionPolicyVersion.findFirst({ where: { tenantId: tenant4.id, recordClass: policy.recordClass, version: 1 } })) await tx.retentionPolicyVersion.create({ data: { tenantId: tenant4.id, recordClass: policy.recordClass, version: 1, retentionDays: policy.days, archiveDays: 0, deletionMode: policy.mode, legalHoldWins: true, effectiveFrom: /* @__PURE__ */ new Date(), status: "ACTIVE", evidenceHash: evidenceHash(policy) } });
            for (const stage of ["OPERATOR", "BRAND", "POLICY", "PROVIDERS", "CATALOG", "GOVERNANCE", "FINANCE", "PROMOTIONS", "OPERATIONS"]) {
              const progress = await tx.onboardingProgress.findFirst({ where: { tenantId: tenant4.id, stage } });
              if (stage === "PROMOTIONS") {
                const transition = preparePromotionProgress(progress, fixture.fixtureHash);
                if (transition.kind === "CREATE") await tx.onboardingProgress.create({ data: { tenantId: tenant4.id, stage, status: "PENDING", evidenceHash: transition.evidenceHash, details: { promotionProvisioning: "PENDING" } } });
                if (transition.kind === "RESET_PENDING") {
                  const reset = await tx.onboardingProgress.updateMany({ where: { id: progress.id, tenantId: tenant4.id, stage, status: "COMPLETE", evidenceHash: transition.previousEvidenceHash }, data: { status: "PENDING", evidenceHash: transition.evidenceHash, completedAt: null, details: { promotionProvisioning: "PENDING" } } });
                  if (reset.count !== 1) throw new Error("ONBOARDING_PROMOTIONS_PROGRESS_STALE");
                }
              } else if (!progress) await tx.onboardingProgress.create({ data: { tenantId: tenant4.id, stage, status: "COMPLETE", evidenceHash: evidenceHash({ fixtureHash: fixture.fixtureHash, stage }), completedAt: /* @__PURE__ */ new Date(), details: stage === "OPERATOR" ? { manifest: { fixtureHash: fixture.fixtureHash, actorId: context.session.itemId, input: { slug: args.slug, operatorName: args.operatorName, brandName: args.brandName, domain: args.domain, currency: args.currency, currencyExponent: args.currencyExponent, jurisdictionCode: args.jurisdictionCode, timezone: args.timezone }, tenantId: tenant4.id, brandId: brand.id, currencyId: currency.id, jurisdictionId: jurisdiction.id } } : {} } });
            }
            for (const stage of ["LICENSING", "CERTIFICATION"]) {
              const progress = await tx.onboardingProgress.findFirst({ where: { tenantId: tenant4.id, stage } });
              if (!progress) await tx.onboardingProgress.create({ data: { tenantId: tenant4.id, stage, status: "BLOCKED", evidenceHash: evidenceHash({ fixtureHash: fixture.fixtureHash, stage, external: true }), details: { externalGate: true } } });
            }
            await appendAudit(tx, tenant4.id, context.session.itemId, "operator.onboarded", "Tenant", tenant4.id, "OPERATOR_ONBOARDING", { fixtureHash: fixture.fixtureHash, brandId: brand.id });
            return { tenantId: tenant4.id, brandId: brand.id };
          });
          await runWithTenantScope(applied.tenantId, async () => {
            await ensurePromotionsThenComplete(
              () => ensureStarterPromotions(context.prisma, applied.tenantId),
              async () => {
                const completeHash = evidenceHash({ fixtureHash: fixture.fixtureHash, stage: "PROMOTIONS" });
                const pendingHash = evidenceHash({ fixtureHash: fixture.fixtureHash, stage: "PROMOTIONS", provisioning: "PENDING" });
                const completed = await context.prisma.onboardingProgress.updateMany({ where: { tenantId: applied.tenantId, stage: "PROMOTIONS", status: "PENDING", evidenceHash: pendingHash }, data: { status: "COMPLETE", evidenceHash: completeHash, completedAt: /* @__PURE__ */ new Date(), details: {} } });
                if (completed.count === 1) return;
                const existing = await context.prisma.onboardingProgress.findFirst({ where: { tenantId: applied.tenantId, stage: "PROMOTIONS", status: "COMPLETE", evidenceHash: completeHash }, select: { id: true } });
                if (!existing) throw new Error("ONBOARDING_PROMOTIONS_PROGRESS_NOT_PENDING");
              }
            );
            await ensureOnboardingCatalogEvents(context.prisma, applied.tenantId, context.session.itemId, appendAudit);
            await context.prisma.user.updateMany({ where: { id: context.session.itemId, tenantId: applied.tenantId }, data: { onboardingStatus: "completed" } });
          });
          return { version: fixture.version, fixtureHash: fixture.fixtureHash, payload: JSON.stringify({ ...fixture, fullProduct: { tenantId: applied.tenantId, brandId: applied.brandId, structures: ["STRAIGHT", "PARLAY", "SYSTEM", "ROUND_ROBIN", "TEASER", "EACH_WAY"], cashOut: true, promotions: true, inPlay: true } }) };
        },
        createCatalogEvent: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canTrade");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canTrade");
            const competition = await tx.competition.findFirst({ where: { id: a.competitionId, tenantId } });
            if (!competition) throw new Error("Not found");
            const startAt = resolveOperatorInstant(a.startAt, await tenantTimeZone(tx, tenantId), "START_TIME");
            let selections;
            try {
              selections = JSON.parse(a.selections);
            } catch {
              throw new Error("INVALID_SELECTIONS");
            }
            if (!Array.isArray(selections) || selections.length < 2 || selections.some((x) => !String(x?.key ?? "").trim() || !String(x?.label ?? "").trim()) || new Set(selections.map((x) => String(x.key).trim())).size !== selections.length) throw new Error("INVALID_SELECTIONS");
            const definition = await tx.marketDefinition.findFirst({ where: { tenantId, key: a.marketDefinition, status: "ACTIVE" }, orderBy: { version: "desc" } });
            if (!definition) throw new Error("MARKET_DEFINITION_NOT_ACTIVE");
            const duplicate = await tx.event.findFirst({ where: { tenantId, externalKey: a.externalKey } });
            if (duplicate) throw new Error("EXTERNAL_KEY_EXISTS");
            const event = await tx.event.create({ data: { tenantId, competitionId: competition.id, externalKey: a.externalKey, name: a.name, startAt, status: "SCHEDULED", version: 1 } });
            const market = await tx.market.create({ data: { tenantId, eventId: event.id, definitionId: definition.id, definitionKey: definition.key, parameters: definition.name ? { name: definition.name } : {}, tradingMode: "PREMATCH", cashOutEnabled: true, status: "SUSPENDED", version: 1 } });
            await tx.tradingStatusChange.create({ data: { tenantId, scopeType: "MARKET", scopeId: market.id, fromStatus: AWAITING_PRICES, toStatus: "SUSPENDED", reason: "Awaiting prices", source: "CATALOG", actorId: context.session.itemId, effectiveAt: /* @__PURE__ */ new Date() } });
            await tx.selection.createMany({ data: selections.map((selection) => ({ tenantId, marketId: market.id, key: String(selection.key), label: String(selection.label), status: "OPEN" })) });
            await appendAudit(tx, tenantId, context.session.itemId, "catalog.event_created", "Event", event.id, "OPERATOR_ENTRY", { competitionId: competition.id, marketId: market.id, definitionId: definition.id, externalKey: a.externalKey, selections });
            return event.id;
          });
        },
        /** Trader pricing: one decimal price per selection of a market, sequenced and enveloped by the server. */
        setMarketPrices: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canTrade");
          let prices;
          try {
            prices = JSON.parse(a.prices);
          } catch {
            throw new Error("INVALID_PRICES");
          }
          if (!prices || typeof prices !== "object" || Array.isArray(prices)) throw new Error("INVALID_PRICES");
          const entries = Object.entries(prices).map(([selectionId, odds]) => [selectionId, String(odds ?? "").trim()]).filter(([, odds]) => odds !== "");
          if (!entries.length || entries.length > 50) throw new Error("INVALID_PRICES");
          for (const [, odds] of entries) {
            if (!/^\d{1,4}(\.\d{1,4})?$/.test(odds) || Number(odds) <= 1) throw new Error("INVALID_DECIMAL_ODDS");
          }
          const line = typeof a.line === "string" ? a.line.trim().slice(0, 32) : "";
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canTrade");
            const market = await tx.market.findFirst({ where: { id: a.marketId, tenantId }, select: { id: true, status: true } });
            const provider = await tx.providerConnection.findFirst({ where: { tenantId, adapterId: "house-sports", certificationStatus: "INTERNAL", status: "ACTIVE" } });
            if (!market || !provider) throw new Error("Not found");
            if (!["OPEN", "SUSPENDED"].includes(market.status)) throw new Error("MARKET_NOT_TRADING");
            const now = /* @__PURE__ */ new Date();
            for (const [selectionId, decimalOdds] of entries) {
              const selection = await tx.selection.findFirst({ where: { id: selectionId, tenantId, marketId: market.id }, select: { id: true } });
              if (!selection) throw new Error("SELECTION_NOT_IN_MARKET");
              const latest = await tx.priceSnapshot.findFirst({ where: { tenantId, selectionId }, orderBy: { receivedAt: "desc" }, select: { sequence: true } });
              const sequence = String((Number.parseInt(latest?.sequence ?? "0", 10) || 0) + 1);
              const payload = { source: "TRADER", marketId: market.id, selectionId, decimalOdds, line, sequence, actorId: context.session.itemId };
              const envelope = await tx.rawEnvelope.create({ data: { tenantId, providerConnectionId: provider.id, direction: "INBOUND", externalId: `trader:${(0, import_node_crypto6.randomUUID)()}`, schemaVersion: "house.v1", payload, payloadHash: evidenceHash(payload), receivedAt: now } });
              await tx.priceSnapshot.create({ data: { tenantId, selectionId, providerConnectionId: provider.id, decimalOdds, line, sequence, effectiveAt: now, receivedAt: now, rawEnvelopeId: envelope.id, status: "OPEN" } });
            }
            await appendAudit(tx, tenantId, context.session.itemId, "market.priced", "Market", market.id, "TRADER_PRICE", { selections: entries.length });
            return entries.length;
          });
        },
        setMarketStatus: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canTrade");
          if (!["OPEN", "SUSPENDED", "CLOSED"].includes(a.status)) throw new Error("INVALID_MARKET_STATUS");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canTrade");
            const market = await tx.market.findFirst({ where: { id: a.marketId, tenantId }, include: { event: { select: { status: true } } } });
            if (!market) throw new Error("Not found");
            if (Number(market.version ?? 1) !== Number(a.expectedVersion) || market.status !== a.expectedStatus) throw new Error("STALE_MARKET_REVIEW_REFRESH_REQUIRED");
            if (a.status === "OPEN" && market.status === "SUSPENDED") {
              const changes = await tx.tradingStatusChange.findMany({ where: { tenantId, scopeType: "MARKET", scopeId: market.id }, select: { fromStatus: true, toStatus: true } });
              const selections = await tx.selection.findMany({ where: { tenantId, marketId: market.id }, select: { id: true } });
              let unpricedSelections = 0;
              for (const selection of selections) {
                if (!await tx.priceSnapshot.findFirst({ where: { tenantId, selectionId: selection.id, status: "OPEN" }, select: { id: true } })) unpricedSelections++;
              }
              assertMarketFirstOpenAllowed({ eventStatus: market.event?.status, createdAwaitingPrices: changes.some((change) => change.fromStatus === AWAITING_PRICES), everOpened: changes.some((change) => change.toStatus === "OPEN"), unpricedSelections, selections: selections.length });
            } else if (a.status === "OPEN") assertMarketOpenAllowed(market.status, market.event?.status);
            if (market.status === a.status) throw new Error(`MARKET_ALREADY_${a.status}`);
            assertMarketTransition(market.status, a.status);
            const updated = await tx.market.updateMany({ where: { id: market.id, tenantId, status: market.status, version: market.version }, data: { status: a.status, version: Number(market.version ?? 0) + 1 } });
            if (updated.count !== 1) throw new Error("STALE_MARKET_STATE");
            await tx.tradingStatusChange.create({ data: { tenantId, scopeType: "MARKET", scopeId: market.id, fromStatus: market.status, toStatus: a.status, reason: a.reason, source: "OPERATOR", actorId: context.session.itemId, effectiveAt: /* @__PURE__ */ new Date() } });
            await appendAudit(tx, tenantId, context.session.itemId, `market.${String(a.status).toLowerCase()}`, "Market", market.id, a.reason, { from: market.status, to: a.status });
            return true;
          });
        },
        // A finished or cancelled game with no open bets can be taken off the working staff lists (test fixtures, mistakes). Nothing is deleted: results, bets, money and audit stay, and a search or the Hidden tab still finds it.
        hideEvent: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canTrade");
          const reason = String(a.reason ?? "").trim();
          if (reason.length < 5) throw new Error("REASON_REQUIRED");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canTrade");
            const event = await tx.event.findFirst({ where: { id: a.eventId, tenantId } });
            if (!event) throw new Error("NOT_FOUND");
            if (event.hiddenAt) throw new Error("EVENT_ALREADY_HIDDEN");
            if (!["ENDED", "CANCELLED"].includes(String(event.status))) throw new Error("EVENT_STILL_ACTIVE");
            const openBets = await tx.wagerLeg.count({ where: { tenantId, eventKey: event.id, wager: { status: { in: ["PENDING", "DELAYED", "ACCEPTED", "OPEN", "PARTIALLY_CASHED_OUT", "GRADED"] } } } });
            if (openBets) throw new Error("EVENT_HAS_OPEN_BETS");
            await tx.event.update({ where: { id: event.id }, data: { hiddenAt: /* @__PURE__ */ new Date(), hiddenReason: reason } });
            await appendAudit(tx, tenantId, context.session.itemId, "event.hidden", "Event", event.id, reason, { name: event.name, status: event.status });
            return true;
          });
        },
        enterEventResult: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canTrade");
          let payload;
          try {
            payload = JSON.parse(a.payload);
          } catch {
            throw new Error("INVALID_CANONICAL_RESULT");
          }
          const canonical2 = parseCanonicalSelectionFacts(payload, a.eventId);
          const payloadHash = evidenceHash(payload);
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canTrade");
            const event = await tx.event.findFirst({ where: { id: a.eventId, tenantId } });
            const provider = await tx.providerConnection.findFirst({ where: { tenantId, adapterId: "house-results", certificationStatus: "INTERNAL", status: "ACTIVE" } });
            if (!event || !provider) throw new Error("Not found");
            if (event.status === "CANCELLED" || new Date(event.startAt).getTime() > Date.now()) throw new Error("EVENT_NOT_STARTED");
            for (const fact of canonical2.facts) {
              const market = await tx.market.findFirst({ where: { id: fact.marketKey, tenantId, eventId: event.id } });
              if (market?.status === "OPEN") {
                assertMarketTransition(market.status, "CLOSED");
                const closed = await tx.market.updateMany({ where: { id: market.id, tenantId, status: "OPEN", version: market.version }, data: { status: "CLOSED", version: Number(market.version ?? 0) + 1 } });
                if (closed.count !== 1) throw new Error("STALE_MARKET_STATE");
                market.status = "CLOSED";
                await tx.tradingStatusChange.create({ data: { tenantId, scopeType: "MARKET", scopeId: market.id, fromStatus: "OPEN", toStatus: "CLOSED", reason: "Closed when the result was entered", source: "OPERATOR", actorId: context.session.itemId, effectiveAt: /* @__PURE__ */ new Date() } });
                await appendAudit(tx, tenantId, context.session.itemId, "market.closed", "Market", market.id, "Closed when the result was entered", { from: "OPEN", to: "CLOSED" });
              }
              const selections = market ? await tx.selection.findMany({ where: { tenantId, marketId: market.id, key: fact.selectionKey }, take: 2 }) : [];
              if (!market || selections.length !== 1) throw new Error("CANONICAL_RESULT_SUBJECT_SCOPE_MISMATCH");
            }
            const latest = await tx.resultVersion.findFirst({ where: { tenantId, eventId: event.id }, orderBy: { version: "desc" } });
            const result = await tx.resultVersion.create({ data: { tenantId, eventId: event.id, providerConnectionId: provider.id, version: (latest?.version ?? 0) + 1, status: "PENDING", payload, payloadHash } });
            await appendAudit(tx, tenantId, context.session.itemId, "result.entered", "ResultVersion", result.id, "PENDING_INDEPENDENT_APPROVAL", { eventId: event.id, payloadHash, version: result.version });
            return result.id;
          });
        },
        requestResultApproval: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canTrade");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canTrade");
            const result = await tx.resultVersion.findFirst({ where: { id: a.resultVersionId, tenantId, status: "PENDING" } });
            if (!result) throw new Error("Not found");
            const payloadHash = resultApprovalHash(result);
            if (await tx.approvalRequest.findFirst({ where: { tenantId, action: "APPROVE_RESULT", payloadHash, status: { in: ["PENDING", "APPROVED"] } }, select: { id: true } })) throw new Error("APPROVAL_ALREADY_REQUESTED");
            const event = await tx.event.findFirst({ where: { id: result.eventId, tenantId }, select: { name: true, startAt: true, status: true, competition: { select: { name: true } } } });
            const approval = await tx.approvalRequest.create({ data: { tenantId, action: "APPROVE_RESULT", payloadHash, ...approvalReview({ action: "APPROVE_RESULT", resultVersionId: result.id, version: result.version, eventId: result.eventId, eventName: event?.name ?? null, competition: event?.competition?.name ?? null, eventStartAt: event?.startAt ?? null, eventStatus: event?.status ?? null, providerConnectionId: result.providerConnectionId, result: result.payload, resultPayloadHash: result.payloadHash }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
            await appendAudit(tx, tenantId, context.session.itemId, "result.approval_requested", "ResultVersion", result.id, a.reason, { approvalId: approval.id, payloadHash });
            return approval.id;
          });
        },
        // A pending version the operator will not apply leaves the queue as REJECTED; its open approval requests lapse with it.
        withdrawResultVersion: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canTrade");
          const reason = String(a.reason ?? "").trim();
          if (!reason) throw new Error("REASON_REQUIRED");
          return context.prisma.$transaction(async (tx) => {
            const actorId = await assertCurrentActor(tx, context, tenantId, "canTrade");
            const result = await tx.resultVersion.findFirst({ where: { id: a.resultVersionId, tenantId, status: "PENDING" } });
            if (!result) throw new Error("RESULT_NOT_PENDING");
            const updated = await tx.resultVersion.updateMany({ where: { id: result.id, tenantId, status: "PENDING" }, data: { status: "REJECTED" } });
            if (updated.count !== 1) throw new Error("RESULT_NOT_PENDING");
            let payloadHash = null;
            try {
              payloadHash = resultApprovalHash(result);
            } catch {
            }
            if (payloadHash) await tx.approvalRequest.updateMany({ where: { tenantId, action: "APPROVE_RESULT", payloadHash, status: "PENDING" }, data: { status: "EXPIRED", decidedAt: /* @__PURE__ */ new Date() } });
            await appendAudit(tx, tenantId, actorId, "result.withdrawn", "ResultVersion", result.id, reason, { payloadHash });
            return true;
          });
        },
        approveResultVersion: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRisk");
          const approved2 = await serializable2(context.prisma, async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRisk");
            let result = await tx.resultVersion.findFirst({ where: { id: a.resultVersionId, tenantId, status: "PENDING" } });
            if (!result) throw new Error("Not found");
            await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${result.eventId} AND tenant = ${tenantId} FOR UPDATE`;
            await tx.$queryRaw`SELECT id FROM "ResultVersion" WHERE id = ${result.id} AND tenant = ${tenantId} FOR UPDATE`;
            await requireTenant({ ...context, prisma: tx }, "canManageRisk");
            result = await tx.resultVersion.findFirst({ where: { id: a.resultVersionId, tenantId, status: "PENDING" } });
            if (!result) throw new Error("STALE_RESULT_STATE");
            const resultEvent = await tx.event.findFirst({ where: { id: result.eventId, tenantId }, select: { startAt: true, status: true } });
            if (!resultEvent || resultEvent.status === "CANCELLED" || new Date(resultEvent.startAt).getTime() > Date.now()) throw new Error("EVENT_NOT_STARTED");
            const payloadHash = resultApprovalHash(result);
            const approval = await tx.approvalRequest.findFirst({ where: { id: a.approvalId, tenantId, action: "APPROVE_RESULT", payloadHash, status: "APPROVED" } });
            if (!approval || !approval.approverId || approval.approverId === approval.requesterId) throw new Error("DUAL_CONTROL_REQUIRED");
            if (approval.expiresAt && new Date(approval.expiresAt) <= /* @__PURE__ */ new Date()) throw new Error("APPROVAL_EXPIRED");
            const used = await tx.approvalRequest.updateMany({ where: { id: approval.id, tenantId, consumedAt: null }, data: { consumedAt: /* @__PURE__ */ new Date(), consumedById: context.session.itemId, consumedKey: `result:${result.id}` } });
            if (used.count !== 1) throw new Error("APPROVAL_ALREADY_USED");
            await tx.resultVersion.updateMany({ where: { tenantId, eventId: result.eventId, status: "APPROVED" }, data: { status: "SUPERSEDED" } });
            await tx.resultVersion.update({ where: { id: result.id }, data: { status: "APPROVED", approvedAt: /* @__PURE__ */ new Date() } });
            await appendAudit(tx, tenantId, context.session.itemId, "result.approved", "ResultVersion", result.id, a.reason, { approvalId: approval.id, payloadHash });
            return true;
          });
          try {
            const { handleSettlementRequested: handleSettlementRequested2 } = await Promise.resolve().then(() => (init_settlement_request(), settlement_request_exports));
            await handleSettlementRequested2(context.prisma, tenantId, { resultVersionId: a.resultVersionId }, async () => void 0);
          } catch (error) {
            console.error("settlement after result approval failed", error instanceof Error ? error.message : error);
          }
          return approved2;
        },
        suspendMarket: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canTrade");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canTrade");
            const m = await tx.market.findFirst({ where: { id: a.marketId, tenantId } });
            if (!m) throw new Error("Not found");
            assertMarketTransition(m.status, "SUSPENDED");
            if (m.status !== "SUSPENDED") {
              const suspended = await tx.market.updateMany({ where: { id: m.id, tenantId, status: m.status, version: m.version }, data: { status: "SUSPENDED", version: { increment: 1 } } });
              if (suspended.count !== 1) throw new Error("STALE_MARKET_STATE");
            }
            await tx.tradingStatusChange.create({ data: { tenantId, scopeType: "MARKET", scopeId: m.id, fromStatus: m.status, toStatus: "SUSPENDED", reason: a.reason, source: "OPERATOR", actorId: context.session.itemId, effectiveAt: /* @__PURE__ */ new Date() } });
            await appendAudit(tx, tenantId, context.session.itemId, "market.suspended", "Market", m.id, a.reason, { from: m.status, to: "SUSPENDED" });
            return true;
          });
        },
        gradeMarket: async (_r, _a, context) => {
          await requireTenant(context, "canManageRisk");
          throw new Error("SELECTION_RESULT_REQUIRED");
        },
        gradeMarketSelection: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRisk");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRisk");
            return gradeSelectionFromApprovedResult(tx, tenantId, context.session.itemId, a);
          });
        },
        createRiskLimit: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRisk");
          positiveMoney(a.maxStakeMinor, "MAX_STAKE");
          positiveMoney(a.maxPayoutMinor, "MAX_PAYOUT");
          positiveMoney(a.maxLiabilityMinor, "MAX_LIABILITY");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRisk");
            const profile = await tx.limitProfile.findFirst({ where: { id: a.profileId, tenantId, status: "ACTIVE" } });
            if (!profile) throw new Error("Not found");
            const scopeType = String(a.scopeType || ""), scopeId = String(a.scopeId || "").trim();
            if (!["TENANT", "MARKET", "EVENT", "PLAYER"].includes(scopeType)) throw new Error("INVALID_LIMIT_SCOPE_TYPE");
            if (scopeType === "TENANT") {
              if (scopeId && scopeId !== tenantId) throw new Error("TENANT_SCOPE_TAKES_NO_TARGET");
            } else {
              if (!scopeId) throw new Error("LIMIT_SCOPE_TARGET_REQUIRED");
              const target = scopeType === "MARKET" ? await tx.market.findFirst({ where: { id: scopeId, tenantId }, select: { id: true } }) : scopeType === "EVENT" ? await tx.event.findFirst({ where: { id: scopeId, tenantId }, select: { id: true } }) : await tx.player.findFirst({ where: { id: scopeId, tenantId }, select: { id: true } });
              if (!target) throw new Error("LIMIT_SCOPE_TARGET_NOT_FOUND");
            }
            const currency = await tx.tenantCurrency.findFirst({ where: { tenantId, status: "ACTIVE", currency: { code: String(a.currency || "") } }, select: { id: true } });
            if (!currency) throw new Error("LIMIT_CURRENCY_NOT_CONFIGURED");
            const rule = await tx.limitRule.create({ data: { tenantId, profileId: profile.id, scopeType, scopeId: scopeType === "TENANT" ? "" : scopeId, maxStakeMinor: a.maxStakeMinor, maxPayoutMinor: a.maxPayoutMinor, maxLiabilityMinor: a.maxLiabilityMinor, currency: a.currency, priority: 100 } });
            await appendAudit(tx, tenantId, context.session.itemId, "risk.limit_created", "LimitRule", rule.id, "OPERATOR_ACTION", { profileId: profile.id, scopeType: a.scopeType, scopeId: a.scopeId });
            return rule.id;
          });
        },
        openWagerInvestigation: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRisk");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRisk");
            const wager = await tx.wager.findFirst({ where: { id: a.wagerId, tenantId } });
            if (!wager) throw new Error("Not found");
            const dispute = await tx.dispute.create({ data: { tenantId, playerId: wager.playerId, wagerId: wager.id, category: a.category, status: "INVESTIGATING", evidence: { reason: a.reason, openedBy: context.session.itemId } } });
            await tx.disputeEvent.create({ data: { tenantId, disputeId: dispute.id, type: "INVESTIGATION_OPENED", actorId: context.session.itemId, evidenceHash: evidenceHash({ wagerId: wager.id, reason: a.reason }), details: { reason: a.reason } } });
            await appendAudit(tx, tenantId, context.session.itemId, "wager.investigation_opened", "Wager", wager.id, a.reason, { disputeId: dispute.id, category: a.category });
            return dispute.id;
          });
        },
        setResponsibleGamingLimit: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageCompliance");
          if (!/^\d+$/.test(a.amountMinor) || BigInt(a.amountMinor) < 0n) throw new Error("INVALID_LIMIT");
          if (!["DEPOSIT", "STAKE", "LOSS", "SESSION"].includes(a.type)) throw new Error("INVALID_LIMIT_TYPE");
          if (!["DAILY", "WEEKLY", "MONTHLY"].includes(a.period)) throw new Error("INVALID_LIMIT_PERIOD");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
            await requireScopedPlayer(tx, tenantId, a.playerId);
            const unit = a.type === "SESSION" ? "MIN" : String(a.currency || "");
            if (a.type === "SESSION") {
              if (a.currency && a.currency !== "MIN") throw new Error("SESSION_LIMIT_IS_MINUTES");
            } else if (!await tx.tenantCurrency.findFirst({ where: { tenantId, status: "ACTIVE", currency: { code: unit } }, select: { id: true } })) throw new Error("LIMIT_CURRENCY_NOT_CONFIGURED");
            if (a.type === "SESSION" && (!/^\d{1,5}$/.test(a.amountMinor) || Number(a.amountMinor) < 1 || Number(a.amountMinor) > { DAILY: 1440, WEEKLY: 10080, MONTHLY: 43200 }[a.period])) throw new Error("INVALID_SESSION_LIMIT");
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`player-limit:${tenantId}:${a.playerId}`}))`;
            const now = /* @__PURE__ */ new Date(), active = await tx.playerLimit.findFirst({ where: { tenantId, playerId: a.playerId, type: a.type, period: a.period, effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, orderBy: { effectiveFrom: "desc" } }), increase = Boolean(active && BigInt(a.amountMinor) > BigInt(active.amountMinor)), effectiveFrom = increase ? new Date(now.getTime() + 24 * 36e5) : now;
            await tx.playerLimit.updateMany({ where: { tenantId, playerId: a.playerId, type: a.type, period: a.period, effectiveFrom: { gt: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, data: { effectiveTo: now } });
            if (active) await tx.playerLimit.update({ where: { id: active.id }, data: { effectiveTo: effectiveFrom } });
            const limit = await tx.playerLimit.create({ data: { tenantId, playerId: a.playerId, type: a.type, period: a.period, amountMinor: a.amountMinor, currency: unit, effectiveFrom } });
            await appendAudit(tx, tenantId, context.session.itemId, "responsible_gaming.limit_set", "Player", a.playerId, increase ? "OPERATOR_ACTION_COOLING_OFF" : "OPERATOR_ACTION", { limitId: limit.id, type: a.type, period: a.period, amountMinor: a.amountMinor, currency: unit, effectiveFrom: effectiveFrom.toISOString() });
            return limit.id;
          }, { isolationLevel: "Serializable" });
        },
        selfExclude: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageCompliance");
          if (!["OPERATOR", "ALL_WAGERING", "ALL_BRANDS"].includes(a.scope)) throw new Error("INVALID_EXCLUSION_SCOPE");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
            await requireScopedPlayer(tx, tenantId, a.playerId);
            const endsAt = a.endsAt ? resolveOperatorInstant(a.endsAt, await tenantTimeZone(tx, tenantId), "EXCLUSION_END") : null;
            if (endsAt && endsAt.getTime() <= Date.now()) throw new Error("INVALID_EXCLUSION_END");
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`self-exclusion:${tenantId}:${a.playerId}`}))`;
            const now = /* @__PURE__ */ new Date(), active = await tx.selfExclusion.findFirst({ where: { tenantId, playerId: a.playerId, status: "ACTIVE", startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, orderBy: { startsAt: "desc" } });
            if (active) {
              const extendsProtection = endsAt === null ? active.endsAt !== null : active.endsAt !== null && endsAt.getTime() > active.endsAt.getTime();
              if (!extendsProtection) return active.id;
              await tx.selfExclusion.update({ where: { id: active.id }, data: { endsAt } });
              await appendAudit(tx, tenantId, context.session.itemId, "responsible_gaming.self_exclusion_extended", "Player", a.playerId, "OPERATOR_ACTION", { exclusionId: active.id, previousEndsAt: active.endsAt?.toISOString() ?? null, endsAt: endsAt?.toISOString() ?? null });
              return active.id;
            }
            const exclusion = await tx.selfExclusion.create({ data: { tenantId, playerId: a.playerId, scope: a.scope, startsAt: now, endsAt, status: "ACTIVE", source: "OPERATOR" } });
            await appendAudit(tx, tenantId, context.session.itemId, "responsible_gaming.self_excluded", "Player", a.playerId, "OPERATOR_ACTION", { exclusionId: exclusion.id, scope: a.scope, endsAt: endsAt?.toISOString() ?? null });
            return exclusion.id;
          }, { isolationLevel: "Serializable" });
        },
        openVerificationCase: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageCompliance");
          if (!["KYC", "AGE", "ADDRESS"].includes(a.type)) throw new Error("INVALID_VERIFICATION_TYPE");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
            await requireScopedPlayer(tx, tenantId, a.playerId);
            const provider = await tx.providerConnection.findFirst({ where: { tenantId, adapterId: "house-kyc", status: "ACTIVE" } });
            if (!provider) throw new Error("KYC_PROVIDER_UNAVAILABLE");
            if (await tx.verificationCase.findFirst({ where: { tenantId, playerId: a.playerId, type: a.type, status: "PENDING" }, select: { id: true } })) throw new Error("VERIFICATION_ALREADY_OPEN");
            const verification = await tx.verificationCase.create({ data: { tenantId, playerId: a.playerId, providerConnectionId: provider.id, type: a.type, status: "PENDING", evidenceReference: a.evidenceReference } });
            await tx.player.update({ where: { id: a.playerId }, data: { kycStatus: "PENDING" } });
            await appendAudit(tx, tenantId, context.session.itemId, "verification.opened", "Player", a.playerId, "COMPLIANCE_REVIEW", { caseId: verification.id, type: a.type });
            return verification.id;
          });
        },
        decideVerificationCase: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageCompliance");
          if (!["APPROVED", "REJECTED"].includes(a.decision)) throw new Error("INVALID_DECISION");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
            const verification = await tx.verificationCase.findFirst({ where: { id: a.caseId, tenantId, status: "PENDING" } });
            if (!verification?.playerId) throw new Error("Not found");
            const decidedCase = await tx.verificationCase.updateMany({ where: { id: verification.id, tenantId, status: "PENDING" }, data: { status: a.decision } });
            if (decidedCase.count !== 1) throw new Error("VERIFICATION_ALREADY_DECIDED");
            await tx.verificationCheck.create({ data: { tenantId, verificationCaseId: verification.id, attempt: 1, decision: a.decision === "APPROVED" ? "PASS" : "FAIL", reasonCode: a.reason } });
            if (verification.type === "KYC" || verification.type === "AGE" && a.decision === "REJECTED") {
              const otherPending = a.decision === "APPROVED" && await tx.verificationCase.findFirst({ where: { tenantId, playerId: verification.playerId, status: "PENDING", id: { not: verification.id }, type: { in: ["KYC", "AGE"] } }, select: { id: true } });
              if (!otherPending) await tx.player.update({ where: { id: verification.playerId }, data: { kycStatus: a.decision } });
            }
            await appendAudit(tx, tenantId, context.session.itemId, "verification.decided", "VerificationCase", verification.id, a.reason, { decision: a.decision, playerId: verification.playerId });
            return true;
          });
        },
        reviewAMLCase: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageAml");
          if (!["OPEN", "REVIEW", "CLOSED"].includes(a.status) || !["LOW", "MEDIUM", "HIGH"].includes(a.riskBand)) throw new Error("INVALID_AML_STATE");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageAml");
            await requireScopedPlayer(tx, tenantId, a.playerId);
            const existing = await tx.aMLCase.findFirst({ where: { tenantId, playerId: a.playerId, status: { not: "CLOSED" } }, orderBy: { createdAt: "desc" } });
            const aml = existing ? await tx.aMLCase.update({ where: { id: existing.id }, data: { status: a.status, riskBand: a.riskBand, ownerId: context.session.itemId, restrictedEvidence: { reason: a.reason } } }) : await tx.aMLCase.create({ data: { tenantId, playerId: a.playerId, status: a.status, riskBand: a.riskBand, ownerId: context.session.itemId, restrictedEvidence: { reason: a.reason } } });
            await tx.player.update({ where: { id: a.playerId }, data: { riskBand: a.riskBand } });
            await appendAudit(tx, tenantId, context.session.itemId, "aml.case_updated", "AMLCase", aml.id, a.reason, { status: a.status, riskBand: a.riskBand, playerId: a.playerId });
            return aml.id;
          });
        },
        settleWager: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRisk");
          return serializable2(context.prisma, async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRisk");
            const fullParts = await tx.wagerPart.findMany({ where: { tenantId, wagerId: a.wagerId }, take: 1 });
            if (fullParts.length) throw new Error("FULL_ENGINE_SETTLEMENT_REQUIRED");
            const old = await tx.settlement.findFirst({ where: { tenantId, wagerId: a.wagerId, inputHash: a.idempotencyKey } });
            if (old) return old.id;
            await lockWagerForSettlement(tx, tenantId, a.wagerId);
            const retry = await tx.settlement.findFirst({ where: { tenantId, wagerId: a.wagerId, inputHash: a.idempotencyKey } });
            if (retry) return retry.id;
            const current = await tx.settlement.findFirst({ where: { tenantId, wagerId: a.wagerId }, orderBy: { version: "desc" } });
            if (current) throw new Error("WAGER_ALREADY_SETTLED");
            const wager = await tx.wager.findFirst({ where: { id: a.wagerId, tenantId }, include: { from_WagerLeg_wager: true } });
            if (!wager) throw new Error("Not found");
            const result = await tx.resultVersion.findFirst({ where: { id: a.resultVersionId, tenantId, status: "APPROVED" } });
            if (!result || !wager.from_WagerLeg_wager.some((leg) => leg.eventKey === result.eventId)) throw new Error("UNAPPROVED_OR_MISMATCHED_RESULT");
            const legIds = wager.from_WagerLeg_wager.map((leg) => leg.id);
            const grades = await tx.legGrade.findMany({ where: { tenantId, wagerLegId: { in: legIds }, marketGrade: { resultVersionId: result.id } }, include: { marketGrade: true } });
            if (grades.length !== legIds.length || grades.some((grade2) => grade2.outcome !== a.outcome)) throw new Error("MISSING_OR_MISMATCHED_GRADE");
            const grade = grades[0];
            const factorNumerator = grade.factorNumerator ? BigInt(grade.factorNumerator) : void 0, factorDenominator = grade.factorDenominator ? BigInt(grade.factorDenominator) : void 0;
            const payout = settlementAmount(BigInt(wager.stakeMinor), decimalOddsFromAmounts(BigInt(wager.potentialReturnMinor), BigInt(wager.stakeMinor)), { outcome: grade.outcome, factorNumerator, factorDenominator });
            const accounts = await accountMap(tx, tenantId, wager.playerId, wager.currency);
            const journal = settlementJournal({ idempotencyKey: `settlement:${a.idempotencyKey}`, stake: BigInt(wager.stakeMinor), payout, currency: wager.currency, pendingAccountId: accounts.WAGERS_PENDING.id, cashAccountId: accounts.PLAYER_CASH.id, revenueAccountId: accounts.GAMING_REVENUE.id, winningsExpenseAccountId: accounts.WINNINGS_EXPENSE.id });
            const posted = await postJournal(tx, tenantId, journal, wager.id);
            const balance = await tx.balanceProjection.findFirst({ where: { tenantId, accountId: accounts.PLAYER_CASH.id }, orderBy: { version: "desc" } });
            const nextBalance = BigInt(balance?.postedMinor ?? "0") + payout;
            await tx.balanceProjection.create({ data: { tenantId, accountId: accounts.PLAYER_CASH.id, postedMinor: String(nextBalance), pendingMinor: balance?.pendingMinor ?? "0", availableMinor: String(BigInt(balance?.availableMinor ?? "0") + (nextBalance - BigInt(balance?.postedMinor ?? "0"))), version: (balance?.version ?? 0) + 1, asOf: /* @__PURE__ */ new Date() } });
            const s = await tx.settlement.create({ data: { tenantId, wagerId: wager.id, resultVersionId: a.resultVersionId, version: 1, outcome: a.outcome, payoutMinor: String(payout), inputHash: a.idempotencyKey, journalTransactionId: posted.id } });
            await tx.hold.updateMany({ where: { tenantId, purposeType: "WAGER", purposeId: wager.id, status: "ACTIVE" }, data: { status: "CAPTURED", version: { increment: 1 } } });
            await tx.wager.update({ where: { id: wager.id }, data: { status: "SETTLED" } });
            await appendAudit(tx, tenantId, context.session.itemId, "wager.settled", "Wager", wager.id, "APPROVED_RESULT", { settlementId: s.id, resultVersionId: result.id, payoutMinor: String(payout) });
            return s.id;
          });
        },
        requestResettlementApproval: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRisk");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRisk");
            const settlement = await tx.settlement.findFirst({ where: { id: a.settlementId, tenantId }, include: { resultVersion: true } });
            const result = await tx.resultVersion.findFirst({ where: { id: a.resultVersionId, tenantId, status: "APPROVED" } });
            if (!settlement?.wagerId || !settlement.resultVersion || !result) throw new Error("Not found");
            if (await tx.wagerPart.findFirst({ where: { tenantId, wagerId: settlement.wagerId } })) throw new Error("FULL_ENGINE_SETTLEMENT_REQUIRED");
            await lockWagerForSettlement(tx, tenantId, settlement.wagerId);
            await assertCurrentSettlement(tx, tenantId, settlement.wagerId, settlement.id);
            if (result.eventId !== settlement.resultVersion.eventId || Number(result.version) <= Number(settlement.resultVersion.version)) throw new Error("OUT_OF_ORDER_RESULT_CORRECTION");
            const action = `RESETTLE_WAGER:${settlement.id}:${result.id}:${a.outcome}:${a.factorNumerator || "-"}:${a.factorDenominator || "-"}`;
            const payloadHash = evidenceHash({ action: "RESETTLE_WAGER", settlementId: settlement.id, resultVersionId: result.id, outcome: a.outcome, factorNumerator: a.factorNumerator ?? null, factorDenominator: a.factorDenominator ?? null });
            const approval = await tx.approvalRequest.create({ data: { tenantId, action, payloadHash, requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
            await appendAudit(tx, tenantId, context.session.itemId, "resettlement.approval_requested", "Settlement", settlement.id, a.reason, { approvalId: approval.id, payloadHash });
            return approval.id;
          });
        },
        resettleWager: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRisk");
          return serializable2(context.prisma, async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRisk");
            const payloadHash = evidenceHash({ action: "RESETTLE_WAGER", settlementId: a.settlementId, resultVersionId: a.resultVersionId, outcome: a.outcome, factorNumerator: a.factorNumerator ?? null, factorDenominator: a.factorDenominator ?? null });
            const action = `RESETTLE_WAGER:${a.settlementId}:${a.resultVersionId}:${a.outcome}:${a.factorNumerator || "-"}:${a.factorDenominator || "-"}`;
            const approval = await tx.approvalRequest.findFirst({ where: { id: a.approvalId, tenantId, action, payloadHash, status: "APPROVED" } });
            if (!approval || !approval.approverId || approval.approverId === approval.requesterId) throw new Error("DUAL_CONTROL_REQUIRED");
            const old = await tx.settlement.findFirst({ where: { id: a.settlementId, tenantId }, include: { wager: true, resultVersion: true, journalTransaction: { include: { from_JournalEntry_transaction: true } } } });
            if (!old?.journalTransaction || !old.wager || !old.resultVersion) throw new Error("Not found");
            if (await tx.wagerPart.findFirst({ where: { tenantId, wagerId: old.wagerId } })) throw new Error("FULL_ENGINE_SETTLEMENT_REQUIRED");
            await lockWagerForSettlement(tx, tenantId, old.wagerId);
            const prior = await tx.settlement.findFirst({ where: { tenantId, wagerId: old.wagerId, inputHash: a.idempotencyKey } });
            if (prior) return prior.id;
            await assertCurrentSettlement(tx, tenantId, old.wagerId, old.id);
            const nextResult = await tx.resultVersion.findFirst({ where: { id: a.resultVersionId, tenantId, status: "APPROVED" } });
            if (!nextResult || nextResult.eventId !== old.resultVersion.eventId || Number(nextResult.version) <= Number(old.resultVersion.version)) throw new Error("OUT_OF_ORDER_RESULT_CORRECTION");
            const original = { idempotencyKey: old.journalTransaction.idempotencyKey, type: old.journalTransaction.type, entries: old.journalTransaction.from_JournalEntry_transaction.map((e) => ({ accountId: e.accountId, currency: e.currency, side: e.side, amount: BigInt(e.amountMinor) })) };
            await postJournal(tx, tenantId, reverseJournal(original, `resettle-reversal:${a.idempotencyKey}`), old.wagerId);
            const accounts = await accountMap(tx, tenantId, old.wager.playerId, old.wager.currency);
            const legs = await tx.wagerLeg.findMany({ where: { tenantId, wagerId: old.wagerId } }), grades = await tx.legGrade.findMany({ where: { tenantId, wagerLegId: { in: legs.map((leg) => leg.id) }, marketGrade: { resultVersionId: a.resultVersionId } } });
            if (!legs.length || grades.length !== legs.length || grades.some((grade2) => grade2.outcome !== a.outcome)) throw new Error("MISSING_OR_MISMATCHED_GRADE");
            const grade = grades[0], factorNumerator = grade.factorNumerator ? BigInt(grade.factorNumerator) : void 0, factorDenominator = grade.factorDenominator ? BigInt(grade.factorDenominator) : void 0;
            const payout = settlementAmount(BigInt(old.wager.stakeMinor), decimalOddsFromAmounts(BigInt(old.wager.potentialReturnMinor), BigInt(old.wager.stakeMinor)), { outcome: grade.outcome, factorNumerator, factorDenominator });
            const replacement = settlementJournal({ idempotencyKey: `resettle-replacement:${a.idempotencyKey}`, stake: BigInt(old.wager.stakeMinor), payout, currency: old.wager.currency, pendingAccountId: accounts.WAGERS_PENDING.id, cashAccountId: accounts.PLAYER_CASH.id, revenueAccountId: accounts.GAMING_REVENUE.id, winningsExpenseAccountId: accounts.WINNINGS_EXPENSE.id });
            const posted = await postJournal(tx, tenantId, replacement, old.wagerId);
            const balance = await tx.balanceProjection.findFirst({ where: { tenantId, accountId: accounts.PLAYER_CASH.id }, orderBy: { version: "desc" } });
            const corrected = BigInt(balance?.postedMinor ?? "0") - BigInt(old.payoutMinor) + payout;
            if (corrected < 0n) throw new Error("RESETTLEMENT_REQUIRES_RECEIVABLE_REVIEW");
            await tx.balanceProjection.create({ data: { tenantId, accountId: accounts.PLAYER_CASH.id, postedMinor: String(corrected), pendingMinor: balance?.pendingMinor ?? "0", availableMinor: String(BigInt(balance?.availableMinor ?? "0") + (corrected - BigInt(balance?.postedMinor ?? "0"))), version: (balance?.version ?? 0) + 1, asOf: /* @__PURE__ */ new Date() } });
            const correctedSettlement = await tx.settlement.create({ data: { tenantId, wagerId: old.wagerId, resultVersionId: a.resultVersionId, version: old.version + 1, outcome: a.outcome, payoutMinor: String(payout), inputHash: a.idempotencyKey, journalTransactionId: posted.id, reversalOfId: old.id } });
            await appendAudit(tx, tenantId, context.session.itemId, "wager.resettled", "Wager", old.wagerId, "DUAL_APPROVED", { approvalId: approval.id, settlementId: correctedSettlement.id, payloadHash });
            return correctedSettlement.id;
          });
        },
        runReconciliation: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageFinance");
          const zone = await tenantTimeZone(context.prisma, tenantId), windowFrom = resolveOperatorInstant(a.windowFrom, zone, "RECONCILIATION_WINDOW"), windowTo = resolveOperatorInstant(a.windowTo, zone, "RECONCILIATION_WINDOW");
          if (windowFrom >= windowTo) throw new Error("INVALID_RECONCILIATION_WINDOW");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageFinance");
            const entries = await tx.journalEntry.findMany({ where: { tenantId, transaction: { effectiveAt: { gte: windowFrom, lte: windowTo } } } }), analysis = analyzeJournalBalances(entries), difference = analysis.absoluteDifferenceMinor;
            const inputHash = evidenceHash({ type: a.type, windowFrom: windowFrom.toISOString(), windowTo: windowTo.toISOString(), entryCount: entries.length, unbalanced: analysis.unbalanced.map((item) => ({ transactionId: item.transactionId, currency: item.currency, debit: String(item.debitMinor), credit: String(item.creditMinor), difference: String(item.differenceMinor) })) });
            const run = await tx.reconciliationRun.create({ data: { tenantId, type: a.type, windowFrom, windowTo, status: "COMPLETED", inputHash, differenceMinor: String(difference) } });
            if (analysis.unbalanced.length) await tx.reconciliationItem.createMany({ data: analysis.unbalanced.map((item) => ({ tenantId, runId: run.id, internalReference: `journal:${item.transactionId}`, providerReference: "internal-ledger-control", differenceMinor: String(item.differenceMinor), currency: item.currency, status: "OPEN" })) });
            await appendAudit(tx, tenantId, context.session.itemId, "reconciliation.completed", "ReconciliationRun", run.id, "OPERATOR_ACTION", { inputHash, differenceMinor: String(difference) });
            return run.id;
          });
        },
        openOperationalIncident: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageIntegrations");
          if (!["SEV1", "SEV2", "SEV3", "SEV4"].includes(a.severity)) throw new Error("INVALID_SEVERITY");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageIntegrations");
            const incident = await tx.incident.create({ data: { tenantId, severity: a.severity, title: a.title, status: "OPEN", commanderId: context.session.itemId, evidence: parseObject(a.evidence, "EVIDENCE") } });
            await appendAudit(tx, tenantId, context.session.itemId, "incident.created", "Incident", incident.id, "OPERATOR_ACTION", { severity: a.severity, title: a.title });
            return incident.id;
          });
        },
        setIncidentStatus: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageIntegrations");
          if (!["OPEN", "MITIGATING", "RESOLVED"].includes(a.status)) throw new Error("INVALID_INCIDENT_STATUS");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageIntegrations");
            const incident = await tx.incident.findFirst({ where: { id: a.incidentId, tenantId } });
            if (!incident) throw new Error("Not found");
            await tx.incident.update({ where: { id: incident.id }, data: { status: a.status, resolvedAt: a.status === "RESOLVED" ? /* @__PURE__ */ new Date() : null } });
            await appendAudit(tx, tenantId, context.session.itemId, "incident.status_changed", "Incident", incident.id, a.reason, { from: incident.status, to: a.status });
            return true;
          });
        },
        generateComplianceReport: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageCompliance");
          const zone = await tenantTimeZone(context.prisma, tenantId), periodStart2 = resolveOperatorInstant(a.periodStart, zone, "REPORT_PERIOD"), periodEnd = resolveOperatorInstant(a.periodEnd, zone, "REPORT_PERIOD");
          if (periodStart2 >= periodEnd) throw new Error("INVALID_REPORT_PERIOD");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
            const [wagers, audits, payments] = await Promise.all([tx.wager.count({ where: { tenantId, createdAt: { gte: periodStart2, lte: periodEnd } } }), tx.auditEvent.count({ where: { tenantId, createdAt: { gte: periodStart2, lte: periodEnd } } }), tx.paymentIntent.count({ where: { tenantId, createdAt: { gte: periodStart2, lte: periodEnd } } })]);
            const version = await tx.complianceReport.count({ where: { tenantId, type: a.type } }) + 1;
            const artifactHash = evidenceHash({ type: a.type, periodStart: periodStart2.toISOString(), periodEnd: periodEnd.toISOString(), wagers, audits, payments, version });
            const report = await tx.complianceReport.create({ data: { tenantId, type: a.type, periodStart: periodStart2, periodEnd, version, artifactHash, artifactReference: "", status: "DRAFT" } });
            await appendAudit(tx, tenantId, context.session.itemId, "report.draft_recorded", "ComplianceReport", report.id, "OPERATOR_ACTION", { artifactHash, type: a.type, counts: { wagers, audits, payments }, artifact: "NOT_GENERATED" });
            return report.id;
          });
        },
        requestSettingChange: async (_r, a, context) => {
          const tenantId = await requireTenant(context);
          if (!/^[A-Za-z][A-Za-z0-9_.-]{1,63}$/.test(a.key)) throw new Error("INVALID_SETTING_KEY");
          const payloadHash = evidenceHash({ action: "SETTING_CHANGE", key: a.key, value: a.value });
          const action = `SETTING_CHANGE:${a.key}:${Buffer.from(a.value).toString("base64url")}`;
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
            const normalized = await normalizeTenantSetting(tx, tenantId, a.key, a.value), current = await tx.configValue.findFirst({ where: { tenantId, key: a.key, scopeType: "TENANT", scopeId: tenantId, effectiveTo: null }, orderBy: [{ effectiveFrom: "desc" }, { id: "desc" }] });
            const approval = await tx.approvalRequest.create({ data: { tenantId, action, payloadHash, ...approvalReview({ action: "SETTING_CHANGE", key: a.key, value: a.value, normalizedValue: normalized.value, valueType: normalized.valueType, scopeType: "TENANT", scopeId: tenantId, before: current ? { id: current.id, value: current.value, policyVersion: current.policyVersion } : null }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
            await appendAudit(tx, tenantId, context.session.itemId, "setting.change_requested", "ApprovalRequest", approval.id, a.reason, { key: a.key, payloadHash });
            return approval.id;
          });
        },
        applyApprovedSetting: async (_r, a, context) => {
          const tenantId = await requireTenant(context);
          const payloadHash = evidenceHash({ action: "SETTING_CHANGE", key: a.key, value: a.value });
          return context.prisma.$transaction(async (tx) => {
            const action = `SETTING_CHANGE:${a.key}:${Buffer.from(a.value).toString("base64url")}`;
            const approval = await consumeApproval(tx, context, { tenantId, capability: "canManageSportsbook", approvalId: a.approvalId, action, payloadHash });
            if (approval.replay) throw new Error("APPROVAL_ALREADY_CONSUMED");
            const normalized = await normalizeTenantSetting(tx, tenantId, a.key, a.value);
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`config:${tenantId}:${a.key}`}))`;
            const now = /* @__PURE__ */ new Date();
            await tx.configValue.updateMany({ where: { tenantId, key: a.key, scopeType: "TENANT", scopeId: tenantId, effectiveTo: null }, data: { effectiveTo: now } });
            const value = normalized.value;
            const setting = await tx.configValue.create({ data: { tenantId, key: a.key, value, valueType: normalized.valueType, scopeType: "TENANT", scopeId: tenantId, policyVersion: `approved:${approval.id}`, effectiveFrom: /* @__PURE__ */ new Date() } });
            await appendAudit(tx, tenantId, context.session.itemId, "setting.changed", "ConfigValue", setting.id, "DUAL_APPROVED", { approvalId: approval.id, key: a.key, payloadHash });
            return setting.id;
          });
        },
        bootstrapIndependentApprover: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRoles");
          if (!/^\S+@\S+\.\S+$/.test(a.email) || String(a.password).length < 12) throw new Error("INVALID_APPROVER");
          return context.transaction(async (txContext) => {
            await txContext.prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`approver-bootstrap:${tenantId}`}))`;
            await assertCurrentActor(txContext.prisma, context, tenantId, "canManageRoles");
            const existing = await txContext.prisma.user.count({ where: { tenantId, role: { canApproveSensitiveActions: true } } });
            if (existing) throw new Error("APPROVER_ALREADY_BOOTSTRAPPED");
            let role = await txContext.prisma.role.findFirst({ where: { tenantId, name: "Independent Approver" } });
            if (!role) role = await txContext.sudo().query.Role.createOne({ data: { tenant: { connect: { id: tenantId } }, name: "Independent Approver", canAccessDashboard: true, canApproveSensitiveActions: true, canReadAudit: true }, query: "id name" });
            const user = await txContext.sudo().query.User.createOne({ data: { tenant: { connect: { id: tenantId } }, role: { connect: { id: role.id } }, name: a.name, email: a.email, password: a.password }, query: "id email" });
            await txContext.prisma.roleGrant.create({ data: { tenantId, userId: user.id, roleId: role.id, scope: { tenantId, bootstrap: true }, effectiveFrom: /* @__PURE__ */ new Date(), status: "ACTIVE" } });
            await appendAudit(txContext.prisma, tenantId, context.session.itemId, "approver.bootstrapped", "User", user.id, "ONE_TIME_DUAL_CONTROL_BOOTSTRAP", { roleId: role.id, emailHash: evidenceHash(a.email.toLowerCase()) });
            return user.id;
          });
        },
        requestRoleDefinition: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRoles"), capabilities = parseRoleCapabilities(a.capabilities), payloadHash = evidenceHash({ action: "ROLE_DEFINITION", name: a.name, capabilities }), action = `ROLE_DEFINITION:${Buffer.from(JSON.stringify({ name: a.name, capabilities })).toString("base64url")}`;
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRoles");
            const approval = await tx.approvalRequest.create({ data: { tenantId, action, payloadHash, ...approvalReview({ action: "ROLE_DEFINITION", name: a.name, capabilities }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
            await appendAudit(tx, tenantId, context.session.itemId, "role.definition_requested", "Tenant", tenantId, a.reason, { approvalId: approval.id, name: a.name, capabilities, payloadHash });
            return approval.id;
          });
        },
        applyApprovedRoleDefinition: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRoles"), capabilities = parseRoleCapabilities(a.capabilities), payloadHash = evidenceHash({ action: "ROLE_DEFINITION", name: a.name, capabilities });
          return context.prisma.$transaction(async (tx) => {
            const action = `ROLE_DEFINITION:${Buffer.from(JSON.stringify({ name: a.name, capabilities })).toString("base64url")}`;
            const approval = await consumeApproval(tx, context, { tenantId, capability: "canManageRoles", approvalId: a.approvalId, action, payloadHash });
            if (approval.replay) throw new Error("APPROVAL_ALREADY_CONSUMED");
            const existing = await tx.role.findFirst({ where: { tenantId, name: a.name } });
            if (existing) throw new Error("ROLE_EXISTS");
            const role = await tx.role.create({ data: { tenantId, name: a.name, ...capabilities } });
            await appendAudit(tx, tenantId, context.session.itemId, "role.defined", "Role", role.id, "DUAL_APPROVED", { approvalId: approval.id, name: a.name, capabilities });
            return role.id;
          });
        },
        requestRoleGrant: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRoles");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRoles");
            const user = await tx.user.findFirst({ where: { id: a.userId, tenantId }, include: { role: true } }), role = await tx.role.findFirst({ where: { id: a.roleId, tenantId } });
            if (!user || !role) throw new Error("Not found");
            const action = `ROLE_GRANT:${user.id}:${role.id}`;
            const payloadHash = evidenceHash({ action: "ROLE_GRANT", userId: user.id, roleId: role.id });
            const { id: _roleId, tenantId: _roleTenant, createdAt: _rc, updatedAt: _ru, ...roleCapabilities } = role;
            const approval = await tx.approvalRequest.create({ data: { tenantId, action, payloadHash, ...approvalReview({ action: "ROLE_GRANT", userId: user.id, userName: user.name, userEmail: user.email, roleId: role.id, roleName: role.name, capabilities: roleCapabilities, replacesRoleId: user.roleId ?? null, replacesRoleName: user.role?.name ?? null }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
            await appendAudit(tx, tenantId, context.session.itemId, "role.grant_requested", "User", user.id, a.reason, { approvalId: approval.id, roleId: role.id, payloadHash });
            return approval.id;
          });
        },
        applyApprovedRoleGrant: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRoles");
          const payloadHash = evidenceHash({ action: "ROLE_GRANT", userId: a.userId, roleId: a.roleId });
          return context.prisma.$transaction(async (tx) => {
            const action = `ROLE_GRANT:${a.userId}:${a.roleId}`;
            const approval = await consumeApproval(tx, context, { tenantId, capability: "canManageRoles", approvalId: a.approvalId, action, payloadHash });
            if (approval.replay) throw new Error("APPROVAL_ALREADY_CONSUMED");
            await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${a.userId} AND tenant = ${tenantId} FOR UPDATE`;
            const user = await tx.user.findFirst({ where: { id: a.userId, tenantId } }), role = await tx.role.findFirst({ where: { id: a.roleId, tenantId } });
            if (!user || !role) throw new Error("Not found");
            const now = /* @__PURE__ */ new Date();
            const superseded = await tx.roleGrant.updateMany({ where: { tenantId, userId: user.id, status: "ACTIVE" }, data: { status: "REVOKED", effectiveTo: now } });
            await tx.user.update({ where: { id: user.id }, data: { roleId: role.id } });
            const grant = await tx.roleGrant.create({ data: { tenantId, userId: user.id, roleId: role.id, scope: { tenantId, approvalId: approval.id, replacesRoleId: user.roleId ?? null }, effectiveFrom: now, status: "ACTIVE" } });
            await appendAudit(tx, tenantId, context.session.itemId, "role.granted", "User", user.id, "DUAL_APPROVED", { approvalId: approval.id, roleId: role.id, grantId: grant.id, previousRoleId: user.roleId ?? null, supersededGrants: superseded.count });
            return grant.id;
          });
        },
        requestRoleRevocation: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRoles");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageRoles");
            const user = await tx.user.findFirst({ where: { id: a.userId, tenantId }, include: { role: true } });
            if (!user?.roleId) throw new Error("Not found");
            const action = `ROLE_REVOKE:${user.id}:${user.roleId}`, payloadHash = evidenceHash({ action: "ROLE_REVOKE", userId: user.id, roleId: user.roleId });
            const approval = await tx.approvalRequest.create({ data: { tenantId, action, payloadHash, ...approvalReview({ action: "ROLE_REVOKE", userId: user.id, userName: user.name, userEmail: user.email, roleId: user.roleId, roleName: user.role?.name ?? null }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
            await appendAudit(tx, tenantId, context.session.itemId, "role.revocation_requested", "User", user.id, a.reason, { approvalId: approval.id, roleId: user.roleId, payloadHash });
            return approval.id;
          });
        },
        applyApprovedRoleRevocation: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRoles");
          const action = `ROLE_REVOKE:${a.userId}:${a.roleId}`, payloadHash = evidenceHash({ action: "ROLE_REVOKE", userId: a.userId, roleId: a.roleId });
          return context.prisma.$transaction(async (tx) => {
            const approval = await consumeApproval(tx, context, { tenantId, capability: "canManageRoles", approvalId: a.approvalId, action, payloadHash });
            if (approval.replay) throw new Error("APPROVAL_ALREADY_CONSUMED");
            await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${a.userId} AND tenant = ${tenantId} FOR UPDATE`;
            const user = await tx.user.findFirst({ where: { id: a.userId, tenantId } });
            if (!user) throw new Error("Not found");
            if (user.roleId !== a.roleId) throw new Error("ROLE_ASSIGNMENT_CHANGED");
            const now = /* @__PURE__ */ new Date(), revoked = await tx.roleGrant.updateMany({ where: { tenantId, userId: user.id, status: "ACTIVE" }, data: { status: "REVOKED", effectiveTo: now } });
            await tx.user.update({ where: { id: user.id }, data: { roleId: null } });
            await appendAudit(tx, tenantId, context.session.itemId, "role.revoked", "User", user.id, "DUAL_APPROVED", { approvalId: approval.id, roleId: a.roleId, revokedGrants: revoked.count });
            return user.id;
          });
        },
        requestOperatorAdmission: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManagePeople"), email = String(a.email ?? "").trim().toLowerCase(), name = String(a.name ?? "").trim();
          if (!/^\S+@\S+\.\S+$/.test(email) || name.length < 2) throw new Error("INVALID_OPERATOR_ADMISSION");
          return context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManagePeople");
            const role = await tx.role.findFirst({ where: { id: a.roleId, tenantId } });
            if (!role) throw new Error("Not found");
            if (await tx.user.findUnique({ where: { email } })) throw new Error("OPERATOR_EMAIL_UNAVAILABLE");
            const emailHash = evidenceHash(email), action = `OPERATOR_ADMISSION:${emailHash}:${role.id}`, payloadHash = evidenceHash({ action: "OPERATOR_ADMISSION", name, email, roleId: role.id });
            const approval = await tx.approvalRequest.create({ data: { tenantId, action, payloadHash, ...approvalReview({ action: "OPERATOR_ADMISSION", name, email, roleId: role.id, roleName: role.name }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
            await appendAudit(tx, tenantId, context.session.itemId, "operator.admission_requested", "ApprovalRequest", approval.id, a.reason, { roleId: role.id, emailHash, payloadHash });
            return approval.id;
          });
        },
        applyApprovedOperatorAdmission: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManagePeople"), email = String(a.email ?? "").trim().toLowerCase(), name = String(a.name ?? "").trim(), emailHash = evidenceHash(email), action = `OPERATOR_ADMISSION:${emailHash}:${a.roleId}`, payloadHash = evidenceHash({ action: "OPERATOR_ADMISSION", name, email, roleId: a.roleId });
          const token = (0, import_node_crypto7.randomBytes)(32).toString("base64url");
          const userId = await context.transaction(async (txContext) => {
            const approval = await consumeApproval(txContext.prisma, context, { tenantId, capability: "canManagePeople", approvalId: a.approvalId, action, payloadHash });
            if (approval.replay) throw new Error("APPROVAL_ALREADY_CONSUMED");
            const role = await txContext.prisma.role.findFirst({ where: { id: a.roleId, tenantId } });
            if (!role) throw new Error("Not found");
            if (await txContext.prisma.user.findUnique({ where: { email } })) throw new Error("OPERATOR_EMAIL_UNAVAILABLE");
            const user = await txContext.sudo().query.User.createOne({ data: { tenant: { connect: { id: tenantId } }, role: { connect: { id: role.id } }, name, email, password: (0, import_node_crypto7.randomBytes)(32).toString("base64url") }, query: "id" });
            await txContext.prisma.user.update({ where: { id: user.id }, data: { passwordResetToken: evidenceHash(token), passwordResetIssuedAt: /* @__PURE__ */ new Date(), passwordResetRedeemedAt: null } });
            await txContext.prisma.roleGrant.create({ data: { tenantId, userId: user.id, roleId: role.id, scope: { tenantId, approvalId: approval.id, admission: true }, effectiveFrom: /* @__PURE__ */ new Date(), status: "ACTIVE" } });
            await appendAudit(txContext.prisma, tenantId, context.session.itemId, "operator.admitted", "User", user.id, "DUAL_APPROVED", { approvalId: approval.id, roleId: role.id, emailHash });
            return user.id;
          });
          await sendPasswordResetEmail(token, email);
          return userId;
        },
        requestSensitiveApproval: async (_r, a, context) => {
          const tenantId = await requireTenant(context);
          if (!/^[a-f0-9]{64}$/i.test(a.payloadHash)) throw new Error("INVALID_PAYLOAD_HASH");
          return (await context.prisma.$transaction(async (tx) => {
            await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
            return tx.approvalRequest.create({ data: { tenantId, action: a.action, payloadHash: a.payloadHash, ...approvalReview({ action: a.action, payloadHash: a.payloadHash, bodyAvailable: false }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          })).id;
        },
        decideSensitiveApproval: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canApproveSensitiveActions");
          const outcome = await serializable2(context.prisma, async (tx) => {
            const actorId = await assertCurrentActor(tx, context, tenantId, "canApproveSensitiveActions");
            const approval = await tx.approvalRequest.findFirst({ where: { id: a.approvalId, tenantId } });
            if (!approval) throw new Error("Not found");
            const decision = a.approve ? "APPROVED" : "REJECTED";
            if (approval.status !== "PENDING") {
              if (approval.approverId === actorId && approval.status === decision && (!a.payloadHash || a.payloadHash === approval.payloadHash)) return { decided: true };
              throw new Error("APPROVAL_ALREADY_DECIDED");
            }
            if (approval.requesterId === actorId) throw new Error("DUAL_CONTROL_REQUIRED");
            if (a.payloadHash && a.payloadHash !== approval.payloadHash) throw new Error("APPROVAL_PAYLOAD_CHANGED");
            const now = /* @__PURE__ */ new Date();
            if (approval.expiresAt && new Date(approval.expiresAt) <= now) {
              await tx.approvalRequest.updateMany({ where: { id: approval.id, tenantId, status: "PENDING" }, data: { status: "EXPIRED" } });
              return { expired: true };
            }
            const updated = await tx.approvalRequest.updateMany({ where: { id: approval.id, tenantId, status: "PENDING", payloadHash: approval.payloadHash, requesterId: { not: actorId } }, data: { approverId: actorId, status: decision, reason: a.reason, decidedAt: now, ...approval.expiresAt ? {} : { expiresAt: new Date(now.getTime() + APPROVAL_TTL_MS) } } });
            if (updated.count !== 1) throw new Error("APPROVAL_ALREADY_DECIDED");
            await appendAudit(tx, tenantId, actorId, a.approve ? "approval.approved" : "approval.rejected", "ApprovalRequest", approval.id, a.reason, { action: approval.action, payloadHash: approval.payloadHash });
            if (!a.approve && approval.action === "APPROVE_RESULT") await rejectApprovedResultVersion(tx, tenantId, actorId, approval, a.reason);
            return { decided: true };
          });
          if (outcome.expired) throw new Error("APPROVAL_EXPIRED");
          return true;
        },
        dismissOperatorOnboarding: async (_r, _a, context) => {
          const userId = context.session?.itemId;
          if (!userId) throw new Error("AUTHENTICATION_REQUIRED");
          await context.prisma.user.updateMany({ where: { id: userId, onboardingStatus: { in: ["not_started", "in_progress"] } }, data: { onboardingStatus: "dismissed" } });
          const user = await context.prisma.user.findUnique({ where: { id: userId }, select: { onboardingStatus: true } });
          return String(user?.onboardingStatus ?? "not_started");
        },
        previewSportsbookOnboarding: async (_root, args, context) => {
          await requireUnscopedCapability(context, "canManageOnboarding");
          const fixture = buildOnboardingFixture(args);
          return { version: fixture.version, fixtureHash: fixture.fixtureHash, payload: JSON.stringify(fixture) };
        },
        acceptStraightWager: async (_root, args, context) => {
          const tenantId = await requireTenant(context);
          if (!context.trustedTenantId) throw new Error("CUSTOMER_SESSION_REQUIRED");
          if (!/^[A-Za-z0-9:_-]{8,128}$/.test(args.idempotencyKey)) throw new Error("INVALID_IDEMPOTENCY_KEY");
          const customerActor = context.customerActor;
          return serializable2(context.prisma, async (tx) => {
            if (customerActor) {
              if (customerActor.tenantId !== tenantId) throw new Error("Not found");
              await assertCurrentCustomerActor(tx, customerActor, true);
            }
            const customerCommand = context.customerCommand;
            if (customerCommand) {
              await tx.$queryRaw`SELECT id FROM "CustomerCommand" WHERE id = ${customerCommand.id} AND tenant = ${tenantId} FOR UPDATE`;
            }
            const prior = await tx.wager.findFirst({ where: { tenantId, idempotencyKey: args.idempotencyKey, ...customerActor ? { playerId: customerActor.playerId } : {} } });
            if (prior) return { accepted: prior.status !== "REJECTED", wagerId: prior.id, rejectionCode: prior.status === "REJECTED" ? "PREVIOUSLY_REJECTED" : null, termsHash: prior.termsHash, potentialReturnMinor: prior.potentialReturnMinor };
            if (customerCommand) {
              const owned = await tx.customerCommand.findFirst({ where: { id: customerCommand.id, tenantId, type: "WAGER", ...customerActor ? { playerId: customerActor.playerId } : {} } });
              if (!owned) throw new Error("Not found");
              if (owned.status !== "IN_PROGRESS") throw new Error("CUSTOMER_COMMAND_ALREADY_COMPLETED");
            }
            const quote = await tx.quote.findFirst({ where: { id: args.quoteId, tenantId, ...customerActor ? { playerId: customerActor.playerId } : {} }, include: { player: true, priceSnapshot: true, selection: { include: { market: { include: { event: true } } } } } });
            if (!quote) throw new Error("Not found");
            const now = /* @__PURE__ */ new Date();
            const [currentTenant, latestPrice] = await Promise.all([
              tx.tenant.findFirst({ where: { id: tenantId, status: "ACTIVE" } }),
              tx.priceSnapshot.findFirst({ where: { tenantId, selectionId: quote.selectionId }, orderBy: { receivedAt: "desc" } })
            ]);
            const eventTradable = Boolean(quote.selection?.market?.event && isEventAcceptingBets(quote.selection.market.event, now));
            const priceCurrent = Boolean(latestPrice && latestPrice.status === "OPEN" && (latestPrice.id === quote.priceSnapshotId || latestPrice.decimalOdds === quote.decimalOdds && String(latestPrice.line ?? "") === String(quote.priceSnapshot?.line ?? "")));
            const [geoApproved, kycApproved, provenance] = await Promise.all([
              currentGeoApproved(tx, tenantId, quote.playerId, now),
              currentKycApproved(tx, tenantId, quote.player, now),
              currentWagerProvenance(tx, tenantId)
            ]);
            const [exclusion, restriction, geo, account, responsibleLimit] = await Promise.all([
              tx.selfExclusion.findFirst({ where: { tenantId, playerId: quote.playerId, status: "ACTIVE", startsAt: { lte: /* @__PURE__ */ new Date() }, OR: [{ endsAt: null }, { endsAt: { gt: /* @__PURE__ */ new Date() } }] } }),
              tx.accountRestriction.findFirst({ where: { tenantId, playerId: quote.playerId, status: "ACTIVE", capability: "WAGER" } }),
              Promise.resolve(geoApproved),
              tx.ledgerAccount.findFirst({ where: { tenantId, playerId: quote.playerId, key: "PLAYER_CASH", currency: quote.currency, status: "ACTIVE" }, include: {} }),
              stakeLimitFacts(tx, tenantId, quote.playerId, now, quote.currency)
            ]);
            const fullLimitViolation = await wagerLimitViolation(tx, tenantId, quote.playerId, BigInt(quote.stakeMinor), now, customerActor?.sessionId);
            let projection = account ? await tx.balanceProjection.findFirst({ where: { tenantId, accountId: account.id }, orderBy: { version: "desc" } }) : null;
            if (projection) {
              await tx.$queryRaw`SELECT id FROM "BalanceProjection" WHERE id = ${projection.id} FOR UPDATE`;
              projection = await tx.balanceProjection.findFirst({ where: { tenantId, accountId: account.id }, orderBy: { version: "desc" } });
            }
            let decision = evaluateAcceptance({ id: quote.id, tenantId, playerId: quote.playerId, selectionId: quote.selectionId, snapshotId: quote.priceSnapshotId, decimalOdds: quote.decimalOdds, stake: BigInt(quote.stakeMinor), currency: quote.currency, expiresAt: quote.expiresAt, policyVersion: quote.policyVersion, rulesHash: quote.termsHash }, { now, tenantActive: Boolean(currentTenant), playerActive: quote.player.status === "ACTIVE", kycApproved, geoApproved: Boolean(geo), selfExcluded: Boolean(exclusion || restriction), wageredInPeriod: fullLimitViolation ? 1n : responsibleLimit?.wageredInPeriod ?? 0n, periodLimit: fullLimitViolation ? 0n : responsibleLimit?.periodLimit, marketOpen: eventTradable && quote.selection.market.status === "OPEN" && quote.selection.status === "OPEN", priceReceivedAt: quote.priceSnapshot.receivedAt, maxPriceAgeMs: maxPriceAgeMs(isLivePricing(quote.selection?.market?.event?.status, quote.selection?.market?.tradingMode)), available: BigInt(projection?.availableMinor ?? "0"), currentLiability: 0n, maxLiability: BigInt(process.env.MAX_LIABILITY_MINOR ?? "100000000") });
            if (decision.accepted) {
              const extra = !priceCurrent ? "PRICE_CHANGED" : (await riskLimitViolation(tx, { tenantId, playerId: quote.playerId, currency: quote.currency, stakeMinor: BigInt(quote.stakeMinor), potentialReturnMinor: decision.potentialReturn, allocations: [{ marketId: quote.selection.marketId, eventId: quote.selection.market.eventId ?? null, stakeMinor: BigInt(quote.stakeMinor), liabilityMinor: decision.liability }], now }))?.code;
              if (extra) decision = { ...decision, accepted: false, rejectionCode: extra, gates: [...decision.gates, { gate: extra === "PRICE_CHANGED" ? "currentPrice" : "riskLimits", passed: false, code: extra }] };
            }
            const wager = await tx.wager.create({ data: { tenantId, playerId: quote.playerId, quoteId: quote.id, ...decision.accepted ? provenance : {}, idempotencyKey: args.idempotencyKey, stakeMinor: quote.stakeMinor, potentialReturnMinor: String(decision.potentialReturn), currency: quote.currency, termsHash: decision.termsHash, status: decision.accepted ? "ACCEPTED" : "REJECTED", acceptedAt: decision.accepted ? /* @__PURE__ */ new Date() : null } });
            await tx.acceptanceDecision.create({ data: { tenantId, wagerId: wager.id, quoteId: quote.id, accepted: decision.accepted, rejectionCode: decision.rejectionCode, gateResults: [...decision.gates, { gate: "provenance", passed: true, ...provenance }], inputHash: decision.termsHash } });
            if (decision.accepted) await tx.wagerLeg.create({ data: { tenantId, wagerId: wager.id, eventKey: quote.selection.market.eventId, marketKey: quote.selection.marketId, selectionKey: quote.selectionId, snapshotId: quote.priceSnapshotId, decimalOdds: quote.decimalOdds, line: quote.priceSnapshot.line, ruleVersion: quote.policyVersion } });
            if (decision.accepted && account && projection) {
              const accounts = await accountMap(tx, tenantId, quote.playerId, quote.currency), stake = BigInt(quote.stakeMinor);
              await postJournal(tx, tenantId, { idempotencyKey: `stake:${args.idempotencyKey}`, type: "WAGER_STAKE", entries: [{ accountId: accounts.PLAYER_CASH.id, currency: quote.currency, side: "DEBIT", amount: stake }, { accountId: accounts.WAGERS_PENDING.id, currency: quote.currency, side: "CREDIT", amount: stake }] }, wager.id);
              await tx.hold.create({ data: { tenantId, accountId: account.id, purposeType: "WAGER", purposeId: wager.id, amountMinor: quote.stakeMinor, status: "CAPTURED", version: 1 } });
              const next = BigInt(projection.postedMinor) - stake;
              await tx.balanceProjection.create({ data: { tenantId, accountId: account.id, postedMinor: String(next), pendingMinor: projection.pendingMinor, availableMinor: String(BigInt(projection.availableMinor) - stake), version: projection.version + 1, asOf: /* @__PURE__ */ new Date() } });
              const exposure = await tx.exposurePosition.findFirst({ where: { tenantId, scopeType: "MARKET", scopeId: quote.selection.marketId, currency: quote.currency } });
              if (exposure) await tx.exposurePosition.update({ where: { id: exposure.id }, data: { stakeMinor: String(BigInt(exposure.stakeMinor) + stake), liabilityMinor: String(BigInt(exposure.liabilityMinor) + decision.liability), version: { increment: 1 }, asOf: /* @__PURE__ */ new Date() } });
              else await tx.exposurePosition.create({ data: { tenantId, scopeType: "MARKET", scopeId: quote.selection.marketId, currency: quote.currency, stakeMinor: quote.stakeMinor, liabilityMinor: String(decision.liability), version: 1, asOf: /* @__PURE__ */ new Date() } });
              await tx.wagerExposureAllocation.create({ data: { tenantId, wagerId: wager.id, marketId: quote.selection.marketId, stakeMinor: quote.stakeMinor, liabilityMinor: String(decision.liability), remainingStakeMinor: quote.stakeMinor, remainingLiabilityMinor: String(decision.liability), version: 1, status: "OPEN" } });
            }
            await appendAudit(tx, tenantId, context.session?.itemId ?? context.trustedActorId ?? quote.playerId, decision.accepted ? "wager.accepted" : "wager.rejected", "Wager", wager.id, decision.rejectionCode ?? "ALL_GATES_PASSED", { termsHash: decision.termsHash, quoteId: quote.id, gateResults: decision.gates });
            if (customerCommand) await finishCustomerCommand(tx, customerCommand.id, decision.accepted ? "SUCCEEDED" : "REJECTED", { state: decision.accepted ? "ACCEPTED" : "REJECTED", accepted: decision.accepted, duplicate: customerCommand.duplicate, wagerId: wager.id, receiptId: wager.id, rejectionCode: decision.rejectionCode ?? null, termsHash: decision.termsHash, potentialReturnMinor: String(decision.potentialReturn) });
            return { accepted: decision.accepted, wagerId: wager.id, rejectionCode: decision.rejectionCode, termsHash: decision.termsHash, potentialReturnMinor: String(decision.potentialReturn) };
          });
        }
      }
    };
  }
});

// features/sportsbook/operations/data-export.ts
async function buildDataExport(prisma, tenantId, type, from, to) {
  const window = { gte: from, lte: to };
  const currencies = await prisma.tenantCurrency.findMany({ where: { tenantId }, include: { currency: true }, take: 100 });
  const exponents = new Map(currencies.filter((row) => row.currency?.code).map((row) => [String(row.currency.code), Number(row.currency.exponent ?? 2)]));
  const amount = (minor2, currency) => {
    const digits = String(minor2 ?? "").trim();
    if (!/^-?\d+$/.test(digits)) return "";
    const exponent = exponents.get(String(currency ?? "")) ?? 2, negative = digits.startsWith("-"), body = digits.replace("-", "").padStart(exponent + 1, "0");
    return `${negative ? "-" : ""}${exponent ? `${body.slice(0, -exponent)}.${body.slice(-exponent)}` : body}`;
  };
  const take = EXPORT_ROW_LIMIT + 1;
  let header = [], rows = [];
  if (type === "AUDIT") {
    const [items, staff] = await Promise.all([prisma.auditEvent.findMany({ where: { tenantId, createdAt: window }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take }), prisma.user.findMany({ where: { tenantId }, select: { id: true, name: true } })]);
    const names = new Map(staff.map((user) => [user.id, user.name || ""]));
    header = ["Recorded (UTC)", "Action", "Staff member", "Record type", "Record id", "Reason", "Record hash", "Previous hash"];
    rows = items.map((item) => [item.createdAt, item.action, names.get(item.actorId) || (item.actorId ? item.actorId : "System"), item.targetType, item.targetId, item.reason, item.hash, item.previousHash]);
  } else if (type === "WAGERS" || type === "REGULATORY") {
    const where = type === "WAGERS" ? { tenantId, createdAt: window } : { tenantId, from_Settlement_wager: { some: { createdAt: window } } };
    const items = await prisma.wager.findMany({ where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take, include: { from_Settlement_wager: { orderBy: { version: "desc" }, take: 1 } } });
    header = ["Bet", "Account", "Placed (UTC)", "Type", "State", "Currency", "Stake", "Possible return", "Outcome", "Paid", "Tax", "Settled (UTC)"];
    rows = items.map((item) => {
      const settled = item.from_Settlement_wager[0];
      return [betReference(item.id), accountNumber(item.playerId), item.createdAt, words(item.structure), words(item.status), item.currency, amount(item.stakeMinor, item.currency), amount(item.potentialReturnMinor, item.currency), settled ? words(displaySettlementOutcome(settled.outcome, item.stakeMinor, settled.payoutMinor)) : "", settled ? amount(settled.payoutMinor, item.currency) : "", settled ? amount(settled.taxMinor, item.currency) : "", settled?.createdAt ?? ""];
    });
  } else if (type === "FINANCE") {
    const items = await prisma.journalEntry.findMany({ where: { tenantId, transaction: { is: { tenantId, effectiveAt: window } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take, include: { transaction: true, account: true } });
    header = ["Effective (UTC)", "Journal", "Journal type", "Journal state", "Ledger account", "Customer account", "Side", "Currency", "Amount"];
    rows = items.map((item) => [item.transaction?.effectiveAt, item.transactionId, words(item.transaction?.type), words(item.transaction?.status), words(item.account?.key), item.account?.playerId ? accountNumber(item.account.playerId) : "", words(item.side), item.currency, amount(item.amountMinor, item.currency)]);
  } else if (type === "CUSTOMERS") {
    const items = await prisma.player.findMany({ where: { tenantId, createdAt: window }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take, include: { from_CustomerCredential_player: { select: { emailMasked: true }, orderBy: { createdAt: "asc" }, take: 1 } } });
    header = ["Account", "Sign-in email (masked)", "Joined (UTC)", "Account state", "Identity check", "Risk band", "Language", "Time zone", "Marketing allowed"];
    rows = items.map((item) => [accountNumber(item.id), item.from_CustomerCredential_player[0]?.emailMasked ?? "", item.createdAt, words(item.status), words(item.kycStatus), words(item.riskBand), item.locale, item.timezone, item.marketingAllowed ? "yes" : "no"]);
  } else {
    const items = await prisma.customerPrivacyRequest.findMany({ where: { tenantId, requestedAt: window }, orderBy: [{ requestedAt: "asc" }, { id: "asc" }], take });
    header = ["Account", "Request", "State", "Requested (UTC)", "Due (UTC)", "Completed (UTC)", "Decision"];
    rows = items.map((item) => [accountNumber(item.playerId), words(item.type), words(item.status), item.requestedAt, item.dueAt, item.completedAt, item.decisionReason]);
  }
  if (rows.length > EXPORT_ROW_LIMIT) throw new Error("EXPORT_TOO_LARGE");
  const csv = [header, ...rows].map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
  return { csv, rowCount: rows.length, contentHash: (0, import_node_crypto8.createHash)("sha256").update(csv).digest("hex") };
}
var import_node_crypto8, EXPORT_TYPES, EXPORT_ROW_LIMIT, EXPORT_CLASSIFICATION, cell, words;
var init_data_export = __esm({
  "features/sportsbook/operations/data-export.ts"() {
    "use strict";
    init_settlement_outcome();
    import_node_crypto8 = require("node:crypto");
    init_references();
    EXPORT_TYPES = ["AUDIT", "WAGERS", "FINANCE", "CUSTOMERS", "REGULATORY", "PRIVACY"];
    EXPORT_ROW_LIMIT = 5e4;
    EXPORT_CLASSIFICATION = {
      AUDIT: "INTERNAL",
      WAGERS: "CONFIDENTIAL",
      FINANCE: "RESTRICTED_FINANCIAL",
      CUSTOMERS: "RESTRICTED_PII",
      REGULATORY: "RESTRICTED_REGULATORY",
      PRIVACY: "RESTRICTED_PII"
    };
    cell = (value) => {
      const text9 = value === null || value === void 0 ? "" : value instanceof Date ? value.toISOString() : String(value);
      return /[",\n\r]/.test(text9) ? `"${text9.replaceAll('"', '""')}"` : text9;
    };
    words = (value) => String(value ?? "").replaceAll("_", " ").toLowerCase();
  }
});

// features/sportsbook/adapters/webhook-egress.ts
async function resolvePublicAddress(hostname) {
  const host = bareHost(hostname), literal = (0, import_node_net.isIP)(host);
  if (literal) {
    if (privateIp(host)) throw new Error("PRIVATE_WEBHOOK_DESTINATION");
    return { address: host, family: literal };
  }
  let timer;
  const records = await Promise.race([(0, import_promises.lookup)(host, { all: true, verbatim: true }), new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("WEBHOOK_DNS_TIMEOUT")), DNS_DEADLINE_MS);
  })]).finally(() => clearTimeout(timer));
  if (!records.length || records.some((record) => privateIp(record.address))) throw new Error("PRIVATE_WEBHOOK_DESTINATION");
  return { address: records[0].address, family: records[0].family };
}
async function validateWebhookDestination(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("INVALID_WEBHOOK_URL");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443" || url.pathname.length > 512 || url.search.length > 1024) throw new Error("UNSAFE_WEBHOOK_URL");
  await resolvePublicAddress(url.hostname);
  const allowlist = (process.env.WEBHOOK_EGRESS_HOSTS ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  if (!allowlist.includes(url.hostname.toLowerCase())) throw new Error("WEBHOOK_HOST_NOT_ALLOWLISTED");
  return url;
}
var import_node_crypto9, import_node_net, import_promises, import_node_https, MAX_WEBHOOK_PAYLOAD_BYTES, DNS_DEADLINE_MS, nonPublic, privateIp, bareHost;
var init_webhook_egress = __esm({
  "features/sportsbook/adapters/webhook-egress.ts"() {
    "use strict";
    import_node_crypto9 = require("node:crypto");
    import_node_net = require("node:net");
    import_promises = require("node:dns/promises");
    import_node_https = require("node:https");
    MAX_WEBHOOK_PAYLOAD_BYTES = 256 * 1024;
    DNS_DEADLINE_MS = 2e3;
    nonPublic = new import_node_net.BlockList();
    for (const [network, prefix] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]]) nonPublic.addSubnet(network, prefix, "ipv4");
    for (const [network, prefix] of [["::", 127], ["::ffff:0:0", 96], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8]]) nonPublic.addSubnet(network, prefix, "ipv6");
    privateIp = (address) => {
      const family = (0, import_node_net.isIP)(address);
      return family === 4 ? nonPublic.check(address, "ipv4") : family === 6 ? nonPublic.check(address, "ipv6") : true;
    };
    bareHost = (hostname) => hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
  }
});

// features/sportsbook/adapters/internal.ts
function installedHouseAdapter(connection, webhookSecret) {
  const kind = String(connection.capabilities?.kind ?? "");
  if (!HOUSE_KINDS.includes(kind)) return null;
  const adapter = new HouseAdapter(kind, webhookSecret);
  if (connection.adapterId !== adapter.manifest().id || connection.certificationStatus !== "INTERNAL" || connection.configReference !== `house:${kind}`) return null;
  return adapter;
}
var import_node_crypto10, HOUSE_KINDS, HOUSE_ENVELOPE_SCHEMA, HouseAdapter;
var init_internal = __esm({
  "features/sportsbook/adapters/internal.ts"() {
    "use strict";
    import_node_crypto10 = require("node:crypto");
    HOUSE_KINDS = ["sports", "results", "kyc", "aml", "geo", "payments", "messaging", "analytics", "tax", "reporting", "integrity", "affiliates", "pam"];
    HOUSE_ENVELOPE_SCHEMA = "house.v1";
    HouseAdapter = class {
      constructor(kind, webhookSecret) {
        this.kind = kind;
        this.webhookSecret = webhookSecret;
        this.results = /* @__PURE__ */ new Map();
        this.fingerprints = /* @__PURE__ */ new Map();
      }
      manifest() {
        return { id: `house-${this.kind}`, version: "1.0.0", schemas: [HOUSE_ENVELOPE_SCHEMA] };
      }
      async capabilities() {
        return { supported: [this.kind, "query", "webhook", "reconcile"], unsupported: ["third-party-certified"] };
      }
      async validateConfig(configRef) {
        return { valid: configRef === `house:${this.kind}`, errors: configRef === `house:${this.kind}` ? [] : [`House config must be house:${this.kind}`] };
      }
      /** Records an operator decision under an idempotency key; a different command under the same key is a conflict. */
      async execute(_ctx, command, idempotencyKey) {
        const fingerprint = JSON.stringify([command.type, command.externalRef ?? null, command.payload ?? null]);
        const prior = this.results.get(idempotencyKey);
        if (prior) {
          if (this.fingerprints.get(idempotencyKey) !== fingerprint) throw new Error("ADAPTER_IDEMPOTENCY_CONFLICT");
          return prior;
        }
        const result = { status: "SUCCEEDED", externalRef: command.externalRef ?? `${this.kind}-${idempotencyKey}`, payload: command.payload };
        this.results.set(idempotencyKey, result);
        this.fingerprints.set(idempotencyKey, fingerprint);
        this.results.set(result.externalRef, result);
        return result;
      }
      /** Process-local memory only: a miss (e.g. after restart) is not evidence of non-effect, so it reports PENDING. */
      async query(_ctx, externalRef) {
        return this.results.get(externalRef) ?? { status: "PENDING", externalRef };
      }
      /** `binding` (tenant + installation id) is covered by the MAC so signed bytes cannot be replayed against another installation. */
      sign(raw, timestamp8, binding) {
        const mac = (0, import_node_crypto10.createHmac)("sha256", this.webhookSecret).update(timestamp8).update(".");
        if (binding !== void 0) mac.update(binding).update(".");
        return mac.update(raw).digest("hex");
      }
      verifyWebhook(raw, headers, binding) {
        const timestamp8 = headers.get("x-openfront-timestamp") ?? "";
        const supplied = headers.get("x-openfront-signature") ?? "";
        const expected = this.sign(raw, timestamp8, binding);
        if (!supplied || supplied.length !== expected.length || !(0, import_node_crypto10.timingSafeEqual)(Buffer.from(supplied), Buffer.from(expected))) return { valid: false, reason: "INVALID_SIGNATURE" };
        try {
          return { valid: true, event: JSON.parse(Buffer.from(raw).toString()) };
        } catch {
          return { valid: false, reason: "INVALID_JSON" };
        }
      }
      normalize(event) {
        return [{ id: event.id, type: event.type, occurredAt: event.occurredAt, payload: event.payload, source: { adapterId: this.manifest().id, version: "1.0.0", externalId: event.id } }];
      }
      async health() {
        return { ok: true, latencyMs: 0, details: "in-house" };
      }
      async *reconcile() {
        for (const result of new Set(this.results.values())) yield result;
      }
    };
  }
});

// features/sportsbook/adapters/the-odds-api.ts
function normaliseOdds(body) {
  if (!Array.isArray(body)) throw new Error("BAD_PROVIDER_PAYLOAD");
  return body.flatMap((e) => (e.bookmakers ?? []).flatMap((b) => (b.markets ?? []).flatMap((m) => (m.outcomes ?? []).filter((o) => Number.isFinite(o.price) && o.price > 1).map((o) => ({
    externalEventId: e.id,
    sport: e.sport_key,
    startsAt: e.commence_time,
    home: e.home_team,
    away: e.away_team,
    bookmaker: b.key,
    market: m.key,
    selection: o.name,
    line: o.point,
    decimalOdds: o.price,
    updatedAt: m.last_update ?? b.last_update
  })))));
}
async function fetchOdds(sport, apiKey = process.env.THE_ODDS_API_KEY, get = fetch) {
  if (!apiKey) throw new Error("ODDS_API_KEY_MISSING");
  const url = `https://api.the-odds-api.com/v4/sports/${encodeURIComponent(sport)}/odds/?regions=uk&markets=h2h&oddsFormat=decimal`;
  const res = await get(url, { headers: { "x-api-key": apiKey }, signal: AbortSignal.timeout(1e4) });
  if (!res.ok) throw new Error(`ODDS_API_HTTP_${res.status}`);
  return { prices: normaliseOdds(await res.json()), creditsRemaining: res.headers.get("x-requests-remaining") };
}
var init_the_odds_api = __esm({
  "features/sportsbook/adapters/the-odds-api.ts"() {
    "use strict";
  }
});

// features/sportsbook/adapters/installation-revision.ts
var providerInstallationRevision;
var init_installation_revision = __esm({
  "features/sportsbook/adapters/installation-revision.ts"() {
    "use strict";
    init_engine();
    providerInstallationRevision = (connection) => evidenceHash({ connectionId: connection.id, adapterId: connection.adapterId ?? "", adapterVersion: connection.adapterVersion ?? "", configReference: connection.configReference ?? "" });
  }
});

// features/sportsbook/adapters/the-odds-api-sync.ts
function referenceBookmaker(configReference) {
  const match = /^the-odds-api:(.+)$/.exec(configReference ?? "");
  return match && BOOKMAKER_KEY.test(match[1]) ? match[1] : null;
}
function canonicalOdds(value) {
  if (!Number.isFinite(value) || value <= 1) return null;
  const text9 = String(value);
  return /^\d{1,12}(\.\d{1,8})?$/.test(text9) ? text9 : null;
}
function planPrices(prices, bookmaker, now, maxAgeMs = DEFAULT_MAX_AGE_MS) {
  const planned = [], skipped = [];
  for (const p2 of prices) {
    const id = externalSelectionId(p2);
    if (p2.bookmaker !== bookmaker) {
      skipped.push({ externalSelectionId: id, reason: "OTHER_BOOKMAKER" });
      continue;
    }
    const updated = instant(p2.updatedAt), starts = instant(p2.startsAt);
    if (!updated || !starts || updated.getTime() > now.getTime() + 6e4) {
      skipped.push({ externalSelectionId: id, reason: "BAD_TIMESTAMP" });
      continue;
    }
    if (starts.getTime() <= now.getTime()) {
      skipped.push({ externalSelectionId: id, reason: "STARTED" });
      continue;
    }
    if (now.getTime() - updated.getTime() > maxAgeMs) {
      skipped.push({ externalSelectionId: id, reason: "STALE" });
      continue;
    }
    const odds = canonicalOdds(p2.decimalOdds);
    if (!odds) {
      skipped.push({ externalSelectionId: id, reason: "BAD_ODDS" });
      continue;
    }
    planned.push({ externalSelectionId: id, decimalOdds: odds, line: p2.line === void 0 || p2.line === null ? "" : String(p2.line), effectiveAt: p2.updatedAt, startsAt: p2.startsAt });
  }
  return { planned, skipped };
}
async function syncTheOddsApi(prisma, opts, deps) {
  const { tenantId, connectionId, sport, actorId } = opts;
  if (!SPORT_KEY.test(sport)) throw new Error("INVALID_SPORT_KEY");
  const connection = await prisma.providerConnection.findFirst({ where: { id: connectionId, tenantId, adapterId: THE_ODDS_API_ADAPTER_ID, status: { in: ["ACTIVE", "DEGRADED"] } } });
  if (!connection || String(connection.capabilities?.kind ?? "") !== "sports") throw new Error("ODDS_CONNECTION_NOT_ADMITTED");
  const bookmaker = referenceBookmaker(connection.configReference);
  if (!bookmaker) throw new Error("ODDS_REFERENCE_BOOKMAKER_NOT_CONFIGURED");
  const now = deps.now ?? (() => /* @__PURE__ */ new Date());
  const summary = { status: "HEALTHY", fetched: 0, applied: 0, unchanged: 0, duplicate: 0, quarantined: 0, failed: 0, unmapped: [], skipped: {}, creditsRemaining: null };
  const started = Date.now();
  let prices;
  try {
    const result = await fetchOdds(sport, deps.apiKey ?? process.env.THE_ODDS_API_KEY, deps.fetchImpl ?? fetch);
    prices = result.prices;
    summary.creditsRemaining = result.creditsRemaining;
  } catch (error) {
    summary.status = "DOWN";
    summary.error = error instanceof Error ? error.message : "FETCH_FAILED";
    await recordHealth(prisma, tenantId, connection.id, summary, Date.now() - started, sport, now());
    return summary;
  }
  const latencyMs = Date.now() - started;
  summary.fetched = prices.length;
  const { planned, skipped } = planPrices(prices, bookmaker, now(), deps.maxAgeMs);
  for (const s of skipped) summary.skipped[s.reason] = (summary.skipped[s.reason] ?? 0) + 1;
  const mappings = planned.length ? await prisma.providerEntityMapping.findMany({
    where: { tenantId, providerConnectionId: connection.id, entityType: SELECTION_ENTITY_TYPE, canonicalType: "Selection", status: "APPROVED", externalId: { in: planned.map((p2) => p2.externalSelectionId) } }
  }) : [];
  const selectionFor = new Map(mappings.map((m) => [m.externalId, m.canonicalId]));
  const revision = providerInstallationRevision(connection);
  for (const price of planned) {
    const selectionId = selectionFor.get(price.externalSelectionId);
    if (!selectionId) {
      summary.unmapped.push(price.externalSelectionId);
      continue;
    }
    try {
      const outcome = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`price:${tenantId}:${selectionId}`}))`;
        const latest = await tx.priceSnapshot.findFirst({ where: { tenantId, selectionId }, orderBy: { receivedAt: "desc" } });
        if (latest && latest.providerConnectionId === connection.id && latest.decimalOdds === price.decimalOdds && (latest.line ?? "") === price.line) return "unchanged";
        const messageKey = `${connection.id}:${price.externalSelectionId}:${price.effectiveAt}`;
        if (await tx.inboxMessage.findFirst({ where: { tenantId, messageKey } })) return "duplicate";
        const previous = latest && /^\d{1,30}$/.test(latest.sequence) ? BigInt(latest.sequence) : 0n;
        const event = { id: messageKey, type: "sports.price.v1", occurredAt: price.effectiveAt, payload: { selectionId, sequence: String(previous + 1n), decimalOdds: price.decimalOdds, line: price.line, effectiveAt: price.effectiveAt, source: { bookmaker, externalSelectionId: price.externalSelectionId } } };
        const envelope = await tx.rawEnvelope.create({ data: { tenantId, providerConnectionId: connection.id, direction: "INBOUND", externalId: messageKey, schemaVersion: THE_ODDS_API_ENVELOPE_SCHEMA, installationRevision: revision, payload: event, payloadHash: evidenceHash(event), receivedAt: now() } });
        const inbox = await tx.inboxMessage.create({ data: { tenantId, rawEnvelopeId: envelope.id, messageKey, type: event.type, status: "PROCESSING", attempts: 1, availableAt: now() } });
        const result = await deps.normalize(tx, { id: inbox.id, tenantId, type: event.type, rawEnvelopeId: envelope.id });
        await deps.appendAudit(tx, tenantId, actorId, result.action, result.targetType, result.targetId, "ODDS_FEED_SYNC", { inboxMessageId: inbox.id, rawEnvelopeId: envelope.id, ...result.details });
        await tx.inboxMessage.update({ where: { id: inbox.id }, data: { status: "COMPLETED" } });
        return result.action === "sports.price_normalized" ? "applied" : result.action.includes("quarantine") ? "quarantined" : "duplicate";
      }, { isolationLevel: "Serializable" });
      summary[outcome]++;
    } catch {
      summary.failed++;
    }
  }
  if (summary.failed || summary.quarantined || summary.unmapped.length) summary.status = "DEGRADED";
  await recordHealth(prisma, tenantId, connection.id, summary, latencyMs, sport, now());
  return summary;
}
async function recordHealth(prisma, tenantId, connectionId, summary, latencyMs, sport, checkedAt) {
  const attempted = summary.applied + summary.failed + summary.quarantined;
  await prisma.providerHealthSample.create({ data: {
    tenantId,
    providerConnectionId: connectionId,
    capability: "sports",
    status: summary.status,
    latencyMs,
    errorRateBasisPoints: attempted ? Math.round((summary.failed + summary.quarantined) * 1e4 / attempted) : 0,
    checkedAt,
    details: { sport, ...summary, unmapped: summary.unmapped.slice(0, 50), unmappedCount: summary.unmapped.length }
  } });
}
var THE_ODDS_API_ADAPTER_ID, THE_ODDS_API_ENVELOPE_SCHEMA, SELECTION_ENTITY_TYPE, DEFAULT_MAX_AGE_MS, BOOKMAKER_KEY, SPORT_KEY, externalSelectionId, ISO_INSTANT, instant;
var init_the_odds_api_sync = __esm({
  "features/sportsbook/adapters/the-odds-api-sync.ts"() {
    "use strict";
    init_the_odds_api();
    init_installation_revision();
    init_engine();
    THE_ODDS_API_ADAPTER_ID = "the-odds-api";
    THE_ODDS_API_ENVELOPE_SCHEMA = "the-odds-api.v1";
    SELECTION_ENTITY_TYPE = "selection";
    DEFAULT_MAX_AGE_MS = 10 * 6e4;
    BOOKMAKER_KEY = /^[a-z0-9_]{1,64}$/;
    SPORT_KEY = /^[a-z0-9_]{1,64}$/;
    externalSelectionId = (p2) => [p2.externalEventId, p2.market, p2.selection, ...p2.line === void 0 || p2.line === null ? [] : [String(p2.line)]].join(":");
    ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;
    instant = (value) => typeof value === "string" && ISO_INSTANT.test(value) && !Number.isNaN(new Date(value).getTime()) ? new Date(value) : null;
  }
});

// features/sportsbook/adapters/inbox-handler.ts
async function normalizeCanonicalInTx(tx, job) {
  {
    const envelope = await tx.rawEnvelope.findFirst({ where: { id: job.rawEnvelopeId, tenantId: job.tenantId }, include: { providerConnection: true } });
    if (!envelope?.providerConnection) throw new Error("MISSING_ENVELOPE");
    if (envelope.providerConnection.tenantId !== job.tenantId || !ADMITTED_ENVELOPE_SCHEMAS.has(envelope.schemaVersion)) throw new Error("PROVIDER_ENVELOPE_NOT_ADMITTED");
    await tx.$queryRaw`SELECT id FROM "ProviderConnection" WHERE id = ${envelope.providerConnection.id} AND tenant = ${job.tenantId} FOR SHARE`;
    const admitted = await tx.providerConnection.findFirst({ where: { id: envelope.providerConnection.id, tenantId: job.tenantId } });
    if (!admitted || admitted.status === "DISABLED" || admitted.certificationStatus === "SUSPENDED") throw new Error("PROVIDER_NOT_ADMITTED");
    if (envelope.installationRevision && envelope.installationRevision !== providerInstallationRevision(admitted)) throw new Error("PROVIDER_INSTALLATION_REVISION_CHANGED");
    const event = payloadObject(envelope.payload), payload = payloadObject(event.payload), type = String(event.type ?? job.type), kind = String(admitted.capabilities?.kind ?? "");
    if (kind === "sports" && type === "sports.price.v1") {
      const selectionId = String(payload.selectionId ?? ""), sequence = String(payload.sequence ?? ""), decimalOdds = String(payload.decimalOdds ?? ""), selection = await tx.selection.findFirst({ where: { id: selectionId, tenantId: job.tenantId }, include: { market: true } }), occurredAt = strictInstant(event.occurredAt), effectiveAt = payload.effectiveAt === void 0 ? occurredAt : strictInstant(payload.effectiveAt);
      if (!selection?.market || !/^\d{1,12}(\.\d{1,8})?$/.test(decimalOdds) || sequenceNumber(sequence) === null || !occurredAt || !effectiveAt) throw new Error("INVALID_CANONICAL_PRICE");
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`price:${job.tenantId}:${selectionId}`}))`;
      const appended = await tx.priceSnapshot.findFirst({ where: { tenantId: job.tenantId, selectionId, rawEnvelopeId: envelope.id } });
      if (appended) return { action: "sports.price_duplicate_preserved", targetType: "Selection", targetId: selectionId, details: { sequence, priceSnapshotId: appended.id } };
      const latest = await tx.priceSnapshot.findFirst({ where: { tenantId: job.tenantId, selectionId }, orderBy: { receivedAt: "desc" } }), current = latest ? sequenceNumber(latest.sequence) : null, next = sequenceNumber(sequence), gap = current !== null && next !== null && next > current + 1n, outOfOrder = current !== null && next !== null && next <= current;
      if (gap || outOfOrder) {
        const quarantine = { providerConnectionId: envelope.providerConnection.id, scopeType: "MARKET", scopeId: selection.market.id, status: gap ? "GAPPED" : "DEGRADED", lastSequence: latest?.sequence ?? "", gapFrom: gap ? String(current + 1n) : sequence, gapTo: gap ? String(next - 1n) : sequence, actionTaken: "MARKET_SUSPENDED_MANUAL_RECOVERY_REQUIRED" }, prior = await tx.feedHealthSnapshot.findFirst({ where: { tenantId: job.tenantId, ...quarantine } });
        if (prior) return { action: "sports.price_quarantine_preserved", targetType: "Market", targetId: selection.market.id, details: { gap, outOfOrder, sequence, feedHealthSnapshotId: prior.id } };
        await tx.feedHealthSnapshot.create({ data: { tenantId: job.tenantId, ...quarantine, heartbeatAt: /* @__PURE__ */ new Date(), lagMs: 0, checkedAt: /* @__PURE__ */ new Date() } });
        if (selection.market.status === "OPEN") {
          await tx.market.updateMany({ where: { id: selection.market.id, tenantId: job.tenantId, status: "OPEN" }, data: { status: "SUSPENDED", version: { increment: 1 } } });
          await tx.tradingStatusChange.create({ data: { tenantId: job.tenantId, scopeType: "MARKET", scopeId: selection.market.id, fromStatus: "OPEN", toStatus: "SUSPENDED", reason: gap ? "PROVIDER_SEQUENCE_GAP" : "PROVIDER_OUT_OF_ORDER", source: "PROVIDER", actorId: envelope.providerConnection.id, effectiveAt: /* @__PURE__ */ new Date() } });
        }
        return { action: "sports.price_quarantined", targetType: "Market", targetId: selection.market.id, details: { gap, outOfOrder, sequence, previousSequence: latest?.sequence ?? null, rawEnvelopeId: envelope.id, recovery: "MANUAL_REQUIRED" } };
      }
      await tx.priceSnapshot.create({ data: { tenantId: job.tenantId, selectionId, providerConnectionId: envelope.providerConnection.id, decimalOdds, line: String(payload.line ?? ""), sequence, effectiveAt, receivedAt: envelope.receivedAt, rawEnvelopeId: envelope.id, status: "OPEN" } });
      await tx.feedHealthSnapshot.create({ data: { tenantId: job.tenantId, providerConnectionId: envelope.providerConnection.id, scopeType: "SELECTION", scopeId: selectionId, status: "HEALTHY", heartbeatAt: /* @__PURE__ */ new Date(), lagMs: Math.max(0, envelope.receivedAt ? new Date(envelope.receivedAt).getTime() - occurredAt.getTime() : 0), lastSequence: sequence, checkedAt: /* @__PURE__ */ new Date(), actionTaken: "PRICE_APPENDED" } });
      return { action: "sports.price_normalized", targetType: "Selection", targetId: selectionId, details: { sequence, decimalOdds } };
    }
    if (kind === "results" && type === "results.final.v1") {
      const eventId = typeof payload.eventId === "string" ? payload.eventId : "";
      if (!eventId || !strictInstant(event.occurredAt)) throw new Error("INVALID_CANONICAL_RESULT");
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`result:${job.tenantId}:${eventId}`}))`;
      const eventRow = await tx.event.findFirst({ where: { id: eventId, tenantId: job.tenantId } });
      if (!eventRow) throw new Error("RESULT_EVENT_NOT_FOUND");
      const latest = await tx.resultVersion.findFirst({ where: { tenantId: job.tenantId, eventId }, orderBy: { version: "desc" } }), payloadHash = evidenceHash(payload), existing = await tx.resultVersion.findFirst({ where: { tenantId: job.tenantId, eventId, payloadHash } });
      if (existing) return { action: "result.duplicate_preserved", targetType: "ResultVersion", targetId: existing.id, details: { payloadHash } };
      const result = await tx.resultVersion.create({ data: { tenantId: job.tenantId, eventId, providerConnectionId: envelope.providerConnection.id, version: Number(latest?.version ?? 0) + 1, status: "PENDING", payload, payloadHash } });
      return { action: "result.received", targetType: "ResultVersion", targetId: result.id, details: { eventId, payloadHash } };
    }
    if (kind === "integrity" && type === "integrity.alert.v1") {
      const opened = await tx.integrityCase.findFirst({ where: { tenantId: job.tenantId, providerConnectionId: envelope.providerConnection.id, restrictedEvidence: { path: ["rawEnvelopeId"], equals: envelope.id } } });
      if (opened) return { action: "integrity.case_preserved", targetType: "IntegrityCase", targetId: opened.id, details: { severity: opened.severity } };
      const item = await tx.integrityCase.create({ data: { tenantId: job.tenantId, playerId: payload.playerId ? String(payload.playerId) : null, eventId: payload.eventId ? String(payload.eventId) : null, wagerId: payload.wagerId ? String(payload.wagerId) : null, providerConnectionId: envelope.providerConnection.id, type: String(payload.type ?? "SUSPICIOUS_BETTING"), status: "OPEN", severity: String(payload.severity ?? "HIGH"), restrictedEvidence: { rawEnvelopeId: envelope.id, evidenceHash: envelope.payloadHash } } });
      return { action: "integrity.case_opened", targetType: "IntegrityCase", targetId: item.id, details: { severity: item.severity } };
    }
    throw new Error(`UNSUPPORTED_INBOX_TYPE:${kind || "unknown"}:${type || "unknown"}`);
  }
}
var ADMITTED_ENVELOPE_SCHEMAS, payloadObject, sequenceNumber, strictInstant;
var init_inbox_handler = __esm({
  "features/sportsbook/adapters/inbox-handler.ts"() {
    "use strict";
    init_engine();
    init_installation_revision();
    init_internal();
    init_the_odds_api_sync();
    ADMITTED_ENVELOPE_SCHEMAS = /* @__PURE__ */ new Set([HOUSE_ENVELOPE_SCHEMA, THE_ODDS_API_ENVELOPE_SCHEMA]);
    payloadObject = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
    sequenceNumber = (value) => /^\d{1,30}$/.test(value) ? BigInt(value) : null;
    strictInstant = (value) => {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    };
  }
});

// features/keystone/database-url.ts
function pooledDatabaseUrl(url, role) {
  if (!url || !/^postgres(ql)?:\/\//.test(url)) return url;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!parsed.searchParams.has("statement_cache_size")) parsed.searchParams.set("statement_cache_size", "0");
  let options = parsed.searchParams.get("options") ?? "";
  if (!/\bjit\s*=/.test(options)) options = `${options} -c jit=off`.trim();
  if (!/\bidle_session_timeout\s*=/.test(options)) options = `${options} -c idle_session_timeout=60000`.trim();
  parsed.searchParams.set("options", options);
  if (!parsed.searchParams.has("max_idle_connection_lifetime")) parsed.searchParams.set("max_idle_connection_lifetime", "30");
  if (!parsed.searchParams.has("pool_timeout")) parsed.searchParams.set("pool_timeout", "20");
  if (!parsed.searchParams.has("connection_limit")) {
    const override = Number(process.env[`DATABASE_POOL_${role.toUpperCase()}`]);
    parsed.searchParams.set("connection_limit", String(Number.isInteger(override) && override > 0 ? override : POOL_SIZES[role]));
  }
  return parsed.toString();
}
var POOL_SIZES;
var init_database_url = __esm({
  "features/keystone/database-url.ts"() {
    "use strict";
    POOL_SIZES = { web: 20, worker: 8, feed: 3 };
  }
});

// features/keystone/prisma.ts
var import_client, import_client2;
var init_prisma = __esm({
  "features/keystone/prisma.ts"() {
    "use strict";
    import_client = require("@prisma/client");
    init_tenant_scope();
    init_database_url();
    import_client2 = require("@prisma/client");
  }
});

// features/sportsbook/api/durable-abuse.ts
var import_node_crypto11;
var init_durable_abuse = __esm({
  "features/sportsbook/api/durable-abuse.ts"() {
    "use strict";
    import_node_crypto11 = require("node:crypto");
    init_prisma();
  }
});

// features/sportsbook/api/bounded-webhook-body.ts
var init_bounded_webhook_body = __esm({
  "features/sportsbook/api/bounded-webhook-body.ts"() {
    "use strict";
  }
});

// features/sportsbook/api/provider-webhook.ts
function providerWebhookSecret() {
  const configured = process.env.PROVIDER_WEBHOOK_SECRET;
  if (configured && configured.length >= 32) return configured;
  const session = process.env.SESSION_SECRET;
  return session && session.length >= 32 ? (0, import_node_crypto12.createHmac)("sha256", session).update("provider-webhook:v1").digest("hex") : null;
}
var import_node_crypto12, REPLAY_MS;
var init_provider_webhook = __esm({
  "features/sportsbook/api/provider-webhook.ts"() {
    "use strict";
    import_node_crypto12 = require("node:crypto");
    init_internal();
    init_durable_abuse();
    init_bounded_webhook_body();
    init_engine();
    init_tenant_scope();
    init_inbox_handler();
    init_sportsbook();
    init_installation_revision();
    REPLAY_MS = 5 * 6e4;
  }
});

// features/sportsbook/domain/retention.ts
function retentionUnsupportedReason(policy) {
  const key2 = `${policy.recordClass}:${policy.deletionMode ?? ""}`;
  return SUPPORTED.has(key2) ? null : `RETENTION_DISPOSITION_NOT_SUPPORTED:${key2}`;
}
function holdProtects(hold, recordClass, candidate) {
  const scopeType = String(hold.scopeType ?? "").trim().toUpperCase(), scopeId = String(hold.scopeId ?? "").trim();
  if (scopeType === "TENANT") return true;
  if (scopeType === "PLAYER") return !!candidate.playerId && scopeId === candidate.playerId;
  if (scopeType === "RECORD") return scopeId === candidate.id;
  if (RECORD_CLASS_SCOPES.has(scopeType)) return scopeType === recordClass && (!scopeId || scopeId === "*" || scopeId === candidate.id);
  return true;
}
async function retentionCandidates(tx, tenantId, policy, windowFrom, windowTo, eligibilityAsOf, holdsAsOf) {
  const unsupported = retentionUnsupportedReason(policy);
  if (unsupported) throw new Error(unsupported);
  if (!Number.isInteger(policy.retentionDays) || policy.retentionDays < 0) throw new Error("RETENTION_POLICY_INVALID");
  if (Number.isNaN(windowFrom.getTime()) || Number.isNaN(windowTo.getTime()) || windowFrom >= windowTo) throw new Error("INVALID_RETENTION_RUN");
  const cutoff = new Date(eligibilityAsOf.getTime() - policy.retentionDays * 864e5);
  const upper = windowTo < cutoff ? windowTo : cutoff;
  let candidates = [];
  if (upper > windowFrom) {
    if (policy.recordClass === "CUSTOMER_SESSION") {
      const rows = await tx.customerSession.findMany({ where: { tenantId, expiresAt: { gte: windowFrom, lt: upper }, OR: [{ revokedAt: { not: null } }, { expiresAt: { lt: eligibilityAsOf } }] }, select: { id: true, playerId: true }, orderBy: { id: "asc" }, take: MAX_RETENTION_CANDIDATES + 1 });
      candidates = rows.map((row) => ({ id: row.id, playerId: row.playerId ?? null }));
    } else {
      const rows = await tx.geoCheck.findMany({ where: { tenantId, checkedAt: { gte: windowFrom, lt: upper } }, select: { id: true, coarseEvidence: true, geoSession: { select: { playerId: true } } }, orderBy: { id: "asc" }, take: MAX_RETENTION_CANDIDATES + 1 });
      candidates = rows.filter((row) => row.coarseEvidence?.retained !== GEO_TOKENIZED_MARKER).map((row) => ({ id: row.id, playerId: row.geoSession?.playerId ?? null }));
    }
  }
  if (candidates.length > MAX_RETENTION_CANDIDATES) throw new Error("RETENTION_WINDOW_TOO_LARGE");
  const holds = await tx.legalHold.findMany({ where: { tenantId, status: "ACTIVE", OR: [{ endsAt: null }, { endsAt: { gt: holdsAsOf } }] }, select: { id: true, scopeType: true, scopeId: true }, orderBy: { id: "asc" } });
  const held = [], eligible = [];
  for (const candidate of candidates) (holds.some((hold) => holdProtects(hold, policy.recordClass, candidate)) ? held : eligible).push(candidate.id);
  const manifestHash = evidenceHash({ policyId: policy.id, policyVersion: policy.version, recordClass: policy.recordClass, deletionMode: policy.deletionMode, retentionDays: policy.retentionDays, windowFrom: windowFrom.toISOString(), windowTo: windowTo.toISOString(), cutoff: cutoff.toISOString(), eligible, held });
  return { cutoff, eligible, held, holdIds: holds.map((hold) => hold.id), candidateCount: candidates.length, manifestHash };
}
var SUPPORTED, RECORD_CLASS_SCOPES, MAX_RETENTION_CANDIDATES, GEO_TOKENIZED_MARKER;
var init_retention = __esm({
  "features/sportsbook/domain/retention.ts"() {
    "use strict";
    init_engine();
    SUPPORTED = /* @__PURE__ */ new Set(["CUSTOMER_SESSION:DELETE", "GEO:TOKENIZE"]);
    RECORD_CLASS_SCOPES = /* @__PURE__ */ new Set(["AUDIT", "CUSTOMER_SESSION", "GEO"]);
    MAX_RETENTION_CANDIDATES = 5e3;
    GEO_TOKENIZED_MARKER = "TOKENIZED_BY_POLICY";
  }
});

// features/sportsbook/domain/totp.ts
function base32Encode(input) {
  let bits = 0, value = 0, result = "";
  for (const byte of input) {
    value = value << 8 | byte;
    bits += 8;
    while (bits >= 5) {
      result += alphabet[value >>> bits - 5 & 31];
      bits -= 5;
    }
  }
  if (bits > 0) result += alphabet[value << 5 - bits & 31];
  return result;
}
function base32Decode(input) {
  let bits = 0, value = 0;
  const bytes = [];
  for (const char of input.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("INVALID_BASE32");
    value = value << 5 | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push(value >>> bits - 8 & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}
function key() {
  const value = process.env.PII_ENCRYPTION_KEY ?? process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("MFA_ENCRYPTION_KEY_REQUIRED");
  return (0, import_node_crypto13.createHash)("sha256").update(value).digest();
}
function encryptTotpSecret(secret2) {
  const iv = (0, import_node_crypto13.randomBytes)(12), cipher = (0, import_node_crypto13.createCipheriv)("aes-256-gcm", key(), iv), data = Buffer.concat([cipher.update(secret2, "utf8"), cipher.final()]);
  return `totp:v1:${iv.toString("base64url")}:${cipher.getAuthTag().toString("base64url")}:${data.toString("base64url")}`;
}
function decryptTotpSecret(value) {
  const [scope, version, ivText, tagText, dataText] = value.split(":");
  if (scope !== "totp" || version !== "v1") throw new Error("INVALID_MFA_SECRET");
  const decipher = (0, import_node_crypto13.createDecipheriv)("aes-256-gcm", key(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataText, "base64url")), decipher.final()]).toString("utf8");
}
function generateTotpSecret() {
  return base32Encode((0, import_node_crypto13.randomBytes)(20));
}
function totpCode(secret2, time = Date.now(), step = 30) {
  const counter = BigInt(Math.floor(time / 1e3 / step)), buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(counter);
  const digest = (0, import_node_crypto13.createHmac)("sha1", base32Decode(secret2)).update(buffer).digest(), offset = digest[digest.length - 1] & 15, value = (digest[offset] & 127) << 24 | (digest[offset + 1] & 255) << 16 | (digest[offset + 2] & 255) << 8 | digest[offset + 3] & 255;
  return String(value % 1e6).padStart(6, "0");
}
function verifyTotp(secret2, supplied, time = Date.now()) {
  if (!/^\d{6}$/.test(supplied)) return false;
  const actual = Buffer.from(supplied);
  return [-1, 0, 1].some((window) => {
    const expected = Buffer.from(totpCode(secret2, time + window * 3e4));
    return expected.length === actual.length && (0, import_node_crypto13.timingSafeEqual)(expected, actual);
  });
}
var import_node_crypto13, alphabet;
var init_totp = __esm({
  "features/sportsbook/domain/totp.ts"() {
    "use strict";
    import_node_crypto13 = require("node:crypto");
    alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  }
});

// features/sportsbook/domain/cashout-economics.ts
function nonNegativeMinor(value, errorCode) {
  if (!/^\d+$/.test(value)) throw new Error(errorCode);
  return BigInt(value);
}
function cashOutPortionMillionths(portionNumerator, portionDenominator) {
  if (!/^\d+$/.test(portionNumerator) || !/^\d+$/.test(portionDenominator)) {
    throw new Error("INVALID_CASH_OUT_PORTION");
  }
  const numerator = BigInt(portionNumerator);
  const denominator = BigInt(portionDenominator);
  if (numerator <= 0n || denominator <= 0n || numerator > denominator) throw new Error("INVALID_CASH_OUT_PORTION");
  const scaled = numerator * PORTION_SCALE;
  if (scaled % denominator !== 0n) throw new Error("CASH_OUT_PORTION_PRECISION_UNSUPPORTED");
  return scaled / denominator;
}
function portionMillionths(row) {
  return cashOutPortionMillionths(row.portionNumerator, row.portionDenominator);
}
function projectCashOutAcceptanceState(rows) {
  const byId = /* @__PURE__ */ new Map();
  for (const row of rows) {
    if (!row.id || byId.has(row.id)) throw new Error("DUPLICATE_CASH_OUT_ACCEPTANCE_ID");
    if (!row.tenantId || !row.wagerId || !row.playerId || !row.offerId || !row.currency || !row.journalTransactionId) {
      throw new Error("INVALID_CASH_OUT_ACCEPTANCE");
    }
    byId.set(row.id, row);
  }
  const acceptedRows = [];
  const reversals = [];
  const reversedIds = /* @__PURE__ */ new Set();
  for (const row of rows) {
    if (row.status === "ACCEPTED") {
      if (row.reversalOfId) throw new Error("INVALID_CASH_OUT_REVERSAL_CHAIN");
      nonNegativeMinor(row.amountMinor, "INVALID_CASH_OUT_AMOUNT");
      portionMillionths(row);
      acceptedRows.push(row);
      continue;
    }
    if (row.status !== "REVERSED" || !row.reversalOfId) throw new Error("INVALID_CASH_OUT_REVERSAL_CHAIN");
    const original = byId.get(row.reversalOfId);
    if (!original || original.status !== "ACCEPTED" || original.reversalOfId) throw new Error("CASH_OUT_REVERSAL_PARENT_REQUIRED");
    if (reversedIds.has(original.id)) throw new Error("DUPLICATE_CASH_OUT_REVERSAL");
    if (row.tenantId !== original.tenantId || row.wagerId !== original.wagerId || row.playerId !== original.playerId || row.offerId !== original.offerId || row.amountMinor !== original.amountMinor || row.currency !== original.currency || row.portionNumerator !== original.portionNumerator || row.portionDenominator !== original.portionDenominator) throw new Error("CASH_OUT_REVERSAL_ECONOMICS_MISMATCH");
    if (!row.journalTransactionId || !original.journalTransactionId || row.journalTransactionId === original.journalTransactionId) {
      throw new Error("CASH_OUT_REVERSAL_JOURNAL_REQUIRED");
    }
    nonNegativeMinor(row.amountMinor, "INVALID_CASH_OUT_AMOUNT");
    portionMillionths(row);
    reversedIds.add(original.id);
    reversals.push(row);
  }
  const effectiveAcceptances = acceptedRows.filter((row) => !reversedIds.has(row.id));
  const closedMillionths = effectiveAcceptances.reduce((sum, row) => sum + portionMillionths(row), 0n);
  if (closedMillionths > PORTION_SCALE) throw new Error("CASH_OUT_PORTION_OVERCOMMITTED");
  const acceptedAmountMinor = effectiveAcceptances.reduce((sum, row) => sum + nonNegativeMinor(row.amountMinor, "INVALID_CASH_OUT_AMOUNT"), 0n);
  const reversedAmountMinor = reversals.reduce((sum, row) => sum + nonNegativeMinor(row.amountMinor, "INVALID_CASH_OUT_AMOUNT"), 0n);
  return {
    accepted: effectiveAcceptances,
    reversals,
    closedMillionths,
    remainingMillionths: PORTION_SCALE - closedMillionths,
    acceptedAmountMinor,
    reversedAmountMinor
  };
}
function remainingStakeByPart(parts, closedMillionths) {
  if (closedMillionths < 0n || closedMillionths > PORTION_SCALE) throw new Error("INVALID_CASH_OUT_PORTION");
  const stakes = parts.map((part) => typeof part.stakeMinor === "bigint" ? part.stakeMinor : nonNegativeMinor(part.stakeMinor, "INVALID_STAKE"));
  if (stakes.some((stake) => stake < 0n)) throw new Error("INVALID_STAKE");
  const total = stakes.reduce((sum, stake) => sum + stake, 0n);
  const remainingTotal = total - total * closedMillionths / PORTION_SCALE;
  const remaining = stakes.map((stake) => stake * (PORTION_SCALE - closedMillionths) / PORTION_SCALE);
  let residual = remainingTotal - remaining.reduce((sum, stake) => sum + stake, 0n);
  for (let index = 0; residual > 0n && index < remaining.length; index++, residual--) remaining[index] += 1n;
  if (residual !== 0n) throw new Error("CASH_OUT_RESIDUAL_ALLOCATION_FAILED");
  return remaining;
}
function projectCashOutState(totalStakeMinor, rows, parts) {
  const totalStake = typeof totalStakeMinor === "bigint" ? totalStakeMinor : nonNegativeMinor(totalStakeMinor, "INVALID_STAKE");
  if (totalStake < 0n) throw new Error("INVALID_STAKE");
  const acceptanceState = projectCashOutAcceptanceState(rows);
  const closedStakeMinor = totalStake * acceptanceState.closedMillionths / PORTION_SCALE;
  const remainingStakeMinor = totalStake - closedStakeMinor;
  let remainingPartStakeMinor;
  if (parts !== void 0) {
    const partTotal = parts.reduce((sum, part) => sum + (typeof part.stakeMinor === "bigint" ? part.stakeMinor : nonNegativeMinor(part.stakeMinor, "INVALID_STAKE")), 0n);
    if (partTotal !== totalStake) throw new Error("CASH_OUT_PART_STAKE_MISMATCH");
    remainingPartStakeMinor = remainingStakeByPart(parts, acceptanceState.closedMillionths);
    if (remainingPartStakeMinor.reduce((sum, stake) => sum + stake, 0n) !== remainingStakeMinor) {
      throw new Error("CASH_OUT_PART_PROJECTION_MISMATCH");
    }
  }
  return { ...acceptanceState, totalStakeMinor: totalStake, closedStakeMinor, remainingStakeMinor, remainingPartStakeMinor };
}
var PORTION_SCALE;
var init_cashout_economics = __esm({
  "features/sportsbook/domain/cashout-economics.ts"() {
    "use strict";
    PORTION_SCALE = 1000000n;
  }
});

// features/keystone/mutations/sportsbook-full.ts
async function combinationSettlement(tx, tenantId, actorId, wagerId, idempotencyKey, correctionOf) {
  const prior = await tx.settlement.findFirst({ where: { tenantId, wagerId, inputHash: idempotencyKey } });
  if (prior) return prior.id;
  await lockWagerForSettlement(tx, tenantId, wagerId);
  const retry = await tx.settlement.findFirst({ where: { tenantId, wagerId, inputHash: idempotencyKey } });
  if (retry) return retry.id;
  const wager = await tx.wager.findFirst({ where: { id: wagerId, tenantId } });
  if (!wager) throw new Error("Not found");
  if (correctionOf) {
    const reviewedLines = await tx.settlementLine.findMany({ where: { tenantId, settlementId: correctionOf.id } });
    if (reviewedLines.some((line) => line.trace?.contract === "openfront.full-straight.initial.v1")) throw new Error("REVIEWED_STRAIGHT_CORRECTION_PLAN_REQUIRED");
    await assertCurrentSettlement(tx, tenantId, wagerId, correctionOf.id);
  }
  if (!correctionOf && !["ACCEPTED", "OPEN", "PARTIALLY_CASHED_OUT", "GRADED"].includes(wager.status)) throw new Error("WAGER_NOT_SETTLEABLE");
  const parts = await tx.wagerPart.findMany({ where: { tenantId, wagerId }, orderBy: { partIndex: "asc" } });
  if (!parts.length) throw new Error("WAGER_PARTS_REQUIRED");
  const legs = await tx.wagerLeg.findMany({ where: { tenantId, wagerId } });
  if (!legs.length) throw new Error("WAGER_LEGS_REQUIRED");
  const legIds = legs.map((leg) => leg.id);
  const allGrades = await tx.legGrade.findMany({ where: { tenantId, wagerLegId: { in: legIds } }, include: { marketGrade: { include: { resultVersion: true } } }, orderBy: { createdAt: "desc" } });
  const latestGrade = /* @__PURE__ */ new Map();
  const acceptedRuleByLeg = new Map(legs.map((leg) => [leg.id, String(leg.ruleVersion ?? "")]));
  for (const grade of allGrades) {
    if (!grade.wagerLegId || grade.marketGrade?.resultVersion?.status !== "APPROVED" || grade.marketGrade?.ruleVersion !== acceptedRuleByLeg.get(grade.wagerLegId)) continue;
    const prior2 = latestGrade.get(grade.wagerLegId), version = Number(grade.marketGrade.resultVersion.version), priorVersion = Number(prior2?.marketGrade?.resultVersion?.version ?? -1);
    if (!prior2 || version > priorVersion) latestGrade.set(grade.wagerLegId, grade);
  }
  if (correctionOf) {
    const oldLines = correctionOf.from_SettlementLine_settlement ?? await tx.settlementLine.findMany({ where: { tenantId, settlementId: correctionOf.id } }), oldGradeIds = [...new Set(oldLines.flatMap((line) => Array.isArray(line.trace?.grades) ? line.trace.grades.map((grade) => String(grade.gradeId)) : []))];
    if (!oldGradeIds.length) throw new Error("SETTLEMENT_GRADE_EVIDENCE_REQUIRED");
    const oldGrades = await tx.legGrade.findMany({ where: { tenantId, id: { in: oldGradeIds } }, include: { marketGrade: { include: { resultVersion: true } } } });
    let advanced = false;
    for (const oldGrade of oldGrades) {
      const nextGrade = latestGrade.get(oldGrade.wagerLegId), oldVersion = Number(oldGrade.marketGrade?.resultVersion?.version), nextVersion = Number(nextGrade?.marketGrade?.resultVersion?.version);
      if (!nextGrade || !Number.isFinite(oldVersion) || !Number.isFinite(nextVersion)) throw new Error("SETTLEMENT_GRADE_EVIDENCE_REQUIRED");
      if (nextVersion < oldVersion) throw new Error("OUT_OF_ORDER_RESULT_CORRECTION");
      if (nextVersion > oldVersion) advanced = true;
    }
    if (!advanced) throw new Error("CORRECTION_REQUIRES_NEWER_RESULT_VERSION");
  }
  if (legs.some((leg) => !latestGrade.has(leg.id))) throw new Error("MISSING_APPROVED_GRADES");
  const resultVersions = [...new Map([...latestGrade.values()].map((grade) => [grade.marketGrade.resultVersion.id, grade.marketGrade.resultVersion])).values()];
  const cashOutRows = await tx.cashOutAcceptance.findMany({ where: { tenantId, wagerId } });
  const cashOutState = projectCashOutState(wager.stakeMinor, cashOutRows, parts);
  const closedMillionths = cashOutState.closedMillionths, remainingStakes = cashOutState.remainingPartStakeMinor;
  if (closedMillionths >= 1000000n) throw new Error("WAGER_FULLY_CASHED_OUT");
  const bonus = wager.bonusAwardId ? await tx.bonusAward.findFirst({ where: { id: wager.bonusAwardId, tenantId }, include: { ruleVersion: true } }) : null;
  let totalStake = 0n, totalPayout = 0n;
  const linePlans = [];
  for (const [partIndex, part] of parts.entries()) {
    if (part.status === "CASHED_OUT") continue;
    const partLegs = legs.filter((leg) => leg.wagerPartId === part.id);
    const stake = remainingStakes[partIndex];
    const calculated = settleCombinationPart({ stakeMinor: stake, stakeReturned: bonus ? Boolean(bonus.stakeReturned) : true, acceptedPotentialReturnMinor: remainingAcceptedReturn(BigInt(part.potentialReturnMinor), BigInt(part.stakeMinor), stake), legs: partLegs.map((leg) => {
      const grade = latestGrade.get(leg.id);
      return { decimalOdds: leg.decimalOdds, outcome: grade.outcome, factorNumerator: grade.factorNumerator ? BigInt(grade.factorNumerator) : void 0, factorDenominator: grade.factorDenominator ? BigInt(grade.factorDenominator) : void 0 };
    }) });
    totalStake += stake;
    totalPayout += calculated.payoutMinor;
    linePlans.push({ part, stake, payout: calculated.payoutMinor, multiplier: calculated.multiplier, inputHash: calculated.inputHash, grades: partLegs.map((leg) => ({ legId: leg.id, gradeId: latestGrade.get(leg.id).id, outcome: latestGrade.get(leg.id).outcome })) });
  }
  const inputHash = evidenceHash({ wagerId, parts: linePlans.map((line) => ({ partId: line.part.id, stake: String(line.stake), payout: String(line.payout), inputHash: line.inputHash })), resultVersionIds: resultVersions.map((item) => item.id), correctionOf: correctionOf?.id ?? null, idempotencyKey });
  const run = await tx.settlementRun.create({ data: { tenantId, triggerType: correctionOf ? "CORRECTION" : "RESULT_APPROVED", resultVersionId: resultVersions[0].id, inputHash, status: "RUNNING", wagersConsidered: 1, wagersSettled: 0, startedAt: /* @__PURE__ */ new Date() } });
  let reversalJournal = null;
  if (correctionOf?.journalTransaction) {
    const original = { idempotencyKey: correctionOf.journalTransaction.idempotencyKey, type: correctionOf.journalTransaction.type, entries: correctionOf.journalTransaction.from_JournalEntry_transaction.map((entry) => ({ accountId: entry.accountId, currency: entry.currency, side: entry.side, amount: BigInt(entry.amountMinor) })) };
    reversalJournal = await postJournal(tx, tenantId, reverseJournal(original, `full-resettle-reversal:${idempotencyKey}`), wagerId);
  }
  const accounts = await accountMap(tx, tenantId, wager.playerId, wager.currency);
  let payoutAccount = accounts.PLAYER_CASH, restrictedPayout = false, conversionComplete = false;
  if (bonus?.awardType === "BONUS_CASH") {
    const requirements = bonus.ruleVersion?.wageringRequirements ?? {}, multiple = BigInt(String(requirements.wageringMultiple ?? "1")), transactions = await tx.bonusTransaction.findMany({ where: { tenantId, awardId: bonus.id, type: "CONSUME" } }), contributed = transactions.reduce((sum, item) => sum + BigInt(item.amountMinor), 0n), required = BigInt(bonus.amountMinor) * multiple;
    conversionComplete = contributed >= required;
    restrictedPayout = !conversionComplete;
    if (restrictedPayout) {
      const bonusAccount = await tx.ledgerAccount.findFirst({ where: { tenantId, playerId: wager.playerId, key: "PLAYER_BONUS", currency: wager.currency } });
      if (!bonusAccount) throw new Error("BONUS_PAYOUT_ACCOUNT_MISSING");
      payoutAccount = bonusAccount;
    }
  }
  const priorBonusTransaction = correctionOf && bonus ? await tx.bonusTransaction.findFirst({ where: { tenantId, awardId: bonus.id, journalTransactionId: correctionOf.journalTransactionId, type: { in: ["RELEASE", "CONVERT"] } } }) : null;
  let bonusBaseRemaining = bonus ? BigInt(bonus.remainingMinor) : 0n;
  if (priorBonusTransaction?.type === "RELEASE") bonusBaseRemaining -= BigInt(priorBonusTransaction.amountMinor);
  const journalEntries = [{ accountId: accounts.WAGERS_PENDING.id, currency: wager.currency, side: "DEBIT", amount: totalStake }];
  if (totalPayout > totalStake) journalEntries.push({ accountId: accounts.WINNINGS_EXPENSE.id, currency: wager.currency, side: "DEBIT", amount: totalPayout - totalStake });
  if (totalPayout > 0n) journalEntries.push({ accountId: payoutAccount.id, currency: wager.currency, side: "CREDIT", amount: totalPayout });
  if (totalStake > totalPayout) journalEntries.push({ accountId: accounts.GAMING_REVENUE.id, currency: wager.currency, side: "CREDIT", amount: totalStake - totalPayout });
  const posted = await postJournal(tx, tenantId, { idempotencyKey: `full-settlement:${idempotencyKey}`, type: correctionOf ? "WAGER_RESETTLEMENT" : "WAGER_SETTLEMENT", entries: journalEntries }, wagerId);
  const oldPayout = correctionOf ? BigInt(correctionOf.payoutMinor) : 0n;
  let originalPayoutAccountId = payoutAccount.id;
  if (correctionOf && oldPayout > 0n) {
    const credits = (correctionOf.journalTransaction?.from_JournalEntry_transaction ?? []).filter((entry) => entry.side === "CREDIT" && BigInt(entry.amountMinor) === oldPayout), playerAccounts = credits.length ? await tx.ledgerAccount.findMany({ where: { tenantId, playerId: wager.playerId, id: { in: credits.map((entry) => entry.accountId) }, key: { in: ["PLAYER_CASH", "PLAYER_BONUS"] } } }) : [];
    if (playerAccounts.length !== 1) throw new Error("SETTLEMENT_PAYOUT_ACCOUNT_EVIDENCE_REQUIRED");
    originalPayoutAccountId = playerAccounts[0].id;
  }
  const adjustProjection = async (accountId, delta) => {
    const balance = await tx.balanceProjection.findFirst({ where: { tenantId, accountId }, orderBy: { version: "desc" } });
    if (!balance) throw new Error("MISSING_BALANCE");
    const next = BigInt(balance.postedMinor) + delta, available = BigInt(balance.availableMinor) + delta;
    if (next < 0n || available < 0n) throw new Error("RESETTLEMENT_REQUIRES_RECEIVABLE_REVIEW");
    await tx.balanceProjection.create({ data: { tenantId, accountId, postedMinor: String(next), pendingMinor: balance.pendingMinor, availableMinor: String(available), version: Number(balance.version) + 1, asOf: /* @__PURE__ */ new Date() } });
  };
  if (originalPayoutAccountId === payoutAccount.id) await adjustProjection(payoutAccount.id, totalPayout - oldPayout);
  else {
    await adjustProjection(originalPayoutAccountId, -oldPayout);
    await adjustProjection(payoutAccount.id, totalPayout);
  }
  if (priorBonusTransaction && bonus && reversalJournal) {
    await tx.bonusTransaction.create({ data: { tenantId, awardId: bonus.id, type: "REVERSE", amountMinor: priorBonusTransaction.amountMinor, remainingMinor: String(bonusBaseRemaining), currency: wager.currency, wagerId, journalTransactionId: reversalJournal.id, idempotencyKey: `bonus-resettle-reverse:${idempotencyKey}`, evidenceHash: evidenceHash({ reversalOf: priorBonusTransaction.id, wagerId }) } });
    await tx.bonusAward.update({ where: { id: bonus.id }, data: { remainingMinor: String(bonusBaseRemaining), status: "ACTIVE" } });
  }
  if (bonus && totalPayout > 0n) {
    if (restrictedPayout) {
      const remaining = bonusBaseRemaining + totalPayout;
      await tx.bonusAward.update({ where: { id: bonus.id }, data: { remainingMinor: String(remaining), status: "ACTIVE" } });
      await tx.bonusTransaction.create({ data: { tenantId, awardId: bonus.id, type: "RELEASE", amountMinor: String(totalPayout), remainingMinor: String(remaining), currency: wager.currency, wagerId, journalTransactionId: posted.id, idempotencyKey: `bonus-settlement:${idempotencyKey}`, evidenceHash: evidenceHash({ bonusAwardId: bonus.id, wagerId, payoutMinor: String(totalPayout), restricted: true }) } });
    } else if (conversionComplete && bonus.awardType === "BONUS_CASH") {
      await tx.bonusAward.update({ where: { id: bonus.id }, data: { status: "CONVERTED" } });
      await tx.bonusTransaction.create({ data: { tenantId, awardId: bonus.id, type: "CONVERT", amountMinor: String(totalPayout), remainingMinor: bonus.remainingMinor, currency: wager.currency, wagerId, journalTransactionId: posted.id, idempotencyKey: `bonus-convert:${idempotencyKey}`, evidenceHash: evidenceHash({ bonusAwardId: bonus.id, wagerId, payoutMinor: String(totalPayout), restricted: false }) } });
    }
  }
  const outcome = combinationSettlementOutcome([...latestGrade.values()].map((grade) => String(grade.outcome)), totalStake, totalPayout);
  const settlement = await tx.settlement.create({ data: { tenantId, wagerId, resultVersionId: resultVersions[0].id, settlementRunId: run.id, version: (correctionOf?.version ?? 0) + 1, outcome, grossPayoutMinor: String(totalPayout), taxMinor: "0", payoutMinor: String(totalPayout), inputHash: idempotencyKey, journalTransactionId: posted.id, reversalOfId: correctionOf?.id ?? null } });
  for (const line of linePlans) {
    await tx.settlementLine.create({ data: { tenantId, settlementId: settlement.id, wagerPartId: line.part.id, lineType: line.payout === 0n ? "LOSS" : line.payout === line.stake ? "STAKE_RETURN" : "PROFIT", amountMinor: String(line.payout), unroundedValue: `${line.payout}.000000`, scale: 6, roundingRule: "DOWN_AT_POSTING", residualMinor: "0", trace: { multiplier: line.multiplier, inputHash: line.inputHash, grades: line.grades } } });
    await tx.wagerPart.update({ where: { id: line.part.id }, data: { status: "SETTLED", gradeSummary: { payoutMinor: String(line.payout), multiplier: line.multiplier, grades: line.grades }, settlementId: settlement.id } });
  }
  await tx.wager.update({ where: { id: wagerId }, data: { status: "SETTLED", version: { increment: 1 } } });
  const allocations = await tx.wagerExposureAllocation.findMany({ where: { tenantId, wagerId } });
  await tx.wagerExposureAllocation.updateMany({ where: { tenantId, wagerId }, data: { remainingStakeMinor: "0", remainingLiabilityMinor: "0", status: "CLOSED", version: { increment: 1 } } });
  for (const marketId of new Set(allocations.map((item) => item.marketId))) {
    const active = await tx.wagerExposureAllocation.findMany({ where: { tenantId, marketId, status: { not: "CLOSED" } } }), stake = active.reduce((sum, item) => sum + BigInt(item.remainingStakeMinor), 0n), liability = active.reduce((sum, item) => sum + BigInt(item.remainingLiabilityMinor), 0n), projection = await tx.exposurePosition.findFirst({ where: { tenantId, scopeType: "MARKET", scopeId: marketId, currency: wager.currency } });
    if (projection) await tx.exposurePosition.update({ where: { id: projection.id }, data: { stakeMinor: String(stake), liabilityMinor: String(liability), version: { increment: 1 }, asOf: /* @__PURE__ */ new Date() } });
  }
  await tx.settlementRun.update({ where: { id: run.id }, data: { status: "COMPLETED", wagersSettled: 1, completedAt: /* @__PURE__ */ new Date() } });
  await appendAudit(tx, tenantId, actorId, correctionOf ? "wager.resettled_full" : "wager.settled_full", "Wager", wagerId, correctionOf ? "DUAL_APPROVED_CORRECTION" : "APPROVED_RESULTS", { settlementId: settlement.id, runId: run.id, payoutMinor: String(totalPayout), inputHash, resultVersionIds: resultVersions.map((item) => item.id) });
  return settlement.id;
}
var import_node_crypto14, graphql2, operatorInstant, allowedEventStates, allowedProviderStates, money2, object, approved, disputeCurrency, nonnegativeMoney, TAX_BASES, TAX_ROUNDING, assertSupportedTaxRule, roundTax, playerLiabilityAsOf, sportsbookFullTypeDefs, sportsbookFullResolvers;
var init_sportsbook_full = __esm({
  "features/keystone/mutations/sportsbook-full.ts"() {
    "use strict";
    init_identity_bootstrap();
    init_lionbet_brand();
    init_settlement_outcome();
    import_node_crypto14 = require("node:crypto");
    init_engine();
    init_ledger();
    init_combination();
    init_sportsbook();
    init_data_export();
    init_mail();
    init_webhook_egress();
    init_internal();
    init_the_odds_api_sync();
    init_inbox_handler();
    init_provider_webhook();
    init_retention();
    init_totp();
    init_session_assurance();
    init_cashout_economics();
    init_trading_eligibility();
    init_full_straight();
    init_approval_control();
    init_zoned_time();
    graphql2 = String.raw;
    operatorInstant = async (context, tenantId, value, label) => resolveOperatorInstant(value, await tenantTimeZone(context.prisma, tenantId), label);
    allowedEventStates = /* @__PURE__ */ new Set(["SCHEDULED", "LIVE", "ENDED", "CANCELLED", "SUSPENDED"]);
    allowedProviderStates = /* @__PURE__ */ new Set(["ACTIVE", "DEGRADED", "DISABLED"]);
    money2 = (value) => {
      positiveMoney(value, "AMOUNT");
      return BigInt(value);
    };
    object = (raw, code) => {
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
        return parsed;
      } catch {
        throw new Error(code);
      }
    };
    approved = async (tx, context, capability, tenantId, id, action, payloadHash, consumedKey) => consumeApproval(tx, context, { tenantId, capability, approvalId: id, action, payloadHash, consumedKey });
    disputeCurrency = async (tx, tenantId, dispute, adjustmentMinor) => {
      if (dispute.wagerId) {
        const wager = await tx.wager.findFirst({ where: { id: dispute.wagerId, tenantId } });
        if (!wager?.currency || wager.playerId !== dispute.playerId) throw new Error("DISPUTE_WAGER_MISMATCH");
        return String(wager.currency);
      }
      if (BigInt(adjustmentMinor) !== 0n) throw new Error("DISPUTE_CURRENCY_REQUIRES_REVIEW");
      return null;
    };
    nonnegativeMoney = (value, code) => {
      const text9 = String(value ?? "");
      if (!/^\d{1,30}$/.test(text9)) throw new Error(code);
      return BigInt(text9);
    };
    TAX_BASES = /* @__PURE__ */ new Set(["STAKE", "WINNINGS", "GGR"]);
    TAX_ROUNDING = /* @__PURE__ */ new Set(["DOWN_AT_POSTING", "UP_AT_POSTING", "HALF_UP_AT_POSTING"]);
    assertSupportedTaxRule = (basis, roundingRule) => {
      if (!TAX_BASES.has(basis)) throw new Error("TAX_BASIS_UNSUPPORTED");
      if (!TAX_ROUNDING.has(roundingRule)) throw new Error("TAX_ROUNDING_UNSUPPORTED");
    };
    roundTax = (numerator, denominator, rule) => {
      const q = numerator / denominator, r = numerator % denominator;
      if (r === 0n || rule === "DOWN_AT_POSTING") return q;
      if (rule === "UP_AT_POSTING") return q + 1n;
      if (rule === "HALF_UP_AT_POSTING") return r * 2n >= denominator ? q + 1n : q;
      throw new Error("TAX_ROUNDING_UNSUPPORTED");
    };
    playerLiabilityAsOf = async (tx, tenantId, currency, asOf) => {
      let total = 0n, count = 0, cursor;
      for (; ; ) {
        const rows = await tx.journalEntry.findMany({ where: { tenantId, currency, account: { accountClass: "LIABILITY", playerId: { not: null }, currency }, transaction: { effectiveAt: { lte: asOf } } }, select: { id: true, side: true, amountMinor: true }, orderBy: { id: "asc" }, take: 1e3, ...cursor ? { skip: 1, cursor: { id: cursor } } : {} });
        for (const row of rows) {
          total += row.side === "CREDIT" ? BigInt(row.amountMinor) : -BigInt(row.amountMinor);
        }
        count += rows.length;
        if (rows.length < 1e3) return { total, count };
        cursor = rows[rows.length - 1].id;
      }
    };
    sportsbookFullTypeDefs = graphql2`
  type OperatorPasswordResetResult { code: String, message: String! }
  type OperatorMfaEnrollment { secret: String!, uri: String! }
  type OperatorMfaCompletion { enabled: Boolean!, recoveryCodes: [String!]!, sessionToken: String! }
  extend type Query {
    operatorSessionAssured: Boolean!
    fullStraightSettlementPlan(wagerId:ID!): String!
  }
  extend type Mutation {
    bootstrapOperatorAdmin(name:String!,email:String!,password:String!): ID!
    beginOperatorMfaEnrollment: OperatorMfaEnrollment!
    completeOperatorMfaEnrollment(code:String!): OperatorMfaCompletion!
    verifyOperatorMfaSession(code:String!): String!
    regenerateOperatorMfaRecoveryCodes(code:String!): [String!]!
    sendUserPasswordResetLink(email:String!): Boolean!
    redeemUserPasswordResetToken(email:String!,token:String!,password:String!): OperatorPasswordResetResult!
    setEventTradingState(eventId:ID!,status:String!,livePhase:String,clockSeconds:Int,reason:String!): Boolean!
    createCompetitionSeason(competitionId:ID!,key:String!,name:String!,startsAt:String!,endsAt:String!): ID!
    createCatalogVenue(key:String!,name:String!,countryCode:String!,timezone:String!): ID!
    createCatalogCompetitor(key:String!,name:String!): ID!
    createCatalogSport(key:String!,name:String!): ID!
    createCatalogCompetition(sportId:ID!,key:String!,name:String!,timezone:String!): ID!
    createCatalogStage(seasonId:ID!,key:String!,name:String!,sortOrder:Int!): ID!
    setCatalogReferenceStatus(type:String!,id:ID!,active:Boolean!,reason:String!): Boolean!
    attachEventParticipant(eventId:ID!,competitorId:ID!,role:String!,sortOrder:Int!): ID!
    rescheduleEvent(eventId:ID!,startAt:String!,reason:String!): Boolean!
    createEventMarket(eventId:ID!,definitionKey:String!,parameters:String!,tradingMode:String!,cashOutEnabled:Boolean!,selections:String!): ID!
    mapProviderEntity(connectionId:ID!,entityType:String!,externalId:String!,canonicalType:String!,canonicalId:ID!,confidence:String!): ID!
    syncOddsFeed(connectionId:ID!,sport:String!): String!
    requestTraderOverride(targetType:String!,targetId:ID!,overrideType:String!,value:String!,expiresAt:String!,reason:String!): ID!
    requestCorrelationRule(groupKey:String!,sportKey:String!,leftMarketId:ID!,rightMarketId:ID!,decision:String!,reason:String!): ID!
    applyCorrelationRule(groupKey:String!,sportKey:String!,leftMarketId:ID!,rightMarketId:ID!,decision:String!,approvalId:ID!): ID!
    applyTraderOverride(overrideId:ID!,approvalId:ID!): Boolean!
    runTradingReplay(connectionId:ID!,scopeType:String!,scopeId:ID!,frontier:String!): ID!
    requestLegalEntity(name:String!,countryCode:String!,registrationReference:String!,reason:String!): ID!
    applyLegalEntity(name:String!,countryCode:String!,registrationReference:String!,approvalId:ID!): ID!
    createJurisdictionPolicyDraft(jurisdictionId:ID!,authorityCitation:String!,policyDocument:String!,effectiveFrom:String!): ID!
    requestJurisdictionActivation(policyId:ID!,operatorJurisdictionId:ID!,externalEvidenceHash:String!,reason:String!): ID!
    applyJurisdictionActivation(policyId:ID!,operatorJurisdictionId:ID!,externalEvidenceHash:String!,approvalId:ID!): Boolean!
    requestOperatorBrand(name:String!,domain:String!,defaultLocale:String!,defaultTimezone:String!,reason:String!): ID!
    applyOperatorBrand(name:String!,domain:String!,defaultLocale:String!,defaultTimezone:String!,approvalId:ID!): ID!
    requestTenantCurrency(code:String!,exponent:Int!,name:String!,depositsEnabled:Boolean!,withdrawalsEnabled:Boolean!,wageringEnabled:Boolean!,defaultForBrand:Boolean!,reason:String!): ID!
    applyTenantCurrency(code:String!,exponent:Int!,name:String!,depositsEnabled:Boolean!,withdrawalsEnabled:Boolean!,wageringEnabled:Boolean!,defaultForBrand:Boolean!,approvalId:ID!): ID!
    requestBrandLocale(brandId:ID!,locale:String!,language:String!,timezone:String!,termsVersion:String!,termsContentHash:String!,reason:String!): ID!
    applyBrandLocale(brandId:ID!,locale:String!,language:String!,timezone:String!,termsVersion:String!,termsContentHash:String!,approvalId:ID!): ID!
    requestHouseRule(name:String!,sportKey:String!,marketDefinitionKey:String!,rules:String!,effectiveFrom:String!,reason:String!): ID!
    applyHouseRule(name:String!,sportKey:String!,marketDefinitionKey:String!,rules:String!,effectiveFrom:String!,approvalId:ID!): ID!
    requestFeatureFlag(key:String!,description:String!,enabled:Boolean!,scopeType:String!,scopeId:String!,expiresAt:String!,reason:String!): ID!
    applyFeatureFlag(key:String!,description:String!,enabled:Boolean!,scopeType:String!,scopeId:String!,expiresAt:String!,approvalId:ID!): ID!
    createPromotionCampaign(key:String!,name:String!,description:String!,type:String!,startsAt:String!,endsAt:String!,budgetMinor:String!,currency:String!,economics:String!,requirements:String!): ID!
    requestPromotionActivation(promotionId:ID!,reason:String!): ID!
    applyPromotionActivation(promotionId:ID!,approvalId:ID!): Boolean!
    requestWebhookEndpoint(name:String!,url:String!,eventTypes:String!,secretReference:String!,reason:String!): ID!
    applyWebhookEndpoint(name:String!,url:String!,eventTypes:String!,secretReference:String!,approvalId:ID!): ID!
    runAdapterCertification(connectionId:ID!): ID!
    setProviderOperationalState(connectionId:ID!,status:String!,reason:String!): Boolean!
    settleCombinationWager(wagerId:ID!,idempotencyKey:String!,planHash:String,expectedActorId:ID,expectedTenantId:ID): ID!
    requestCombinationResettlement(settlementId:ID!,reason:String!): ID!
    resettleCombinationWager(settlementId:ID!,approvalId:ID!,idempotencyKey:String!): ID!
    requestCashOutCorrection(acceptanceId:ID!,reason:String!): ID!
    correctCashOut(acceptanceId:ID!,approvalId:ID!,idempotencyKey:String!): ID!
    recordComplianceScreening(playerId:ID!,screeningType:String!,status:String!,reason:String!,evidenceReference:String!): ID!
    requestDisputeResolution(disputeId:ID!,resolution:String!,adjustmentMinor:String!,reason:String!): ID!
    withdrawDisputeProposal(disputeId:ID!,reason:String!): ID!
    transitionPrivacyRequest(requestId:ID!,status:String!,reason:String!,artifactReference:String): Boolean!
    applyDisputeResolution(disputeId:ID!,resolution:String!,adjustmentMinor:String!,approvalId:ID!): Boolean!
    setSupportCaseStatus(caseId:ID!,status:String!,customerMessage:String!,reason:String!): Boolean!
    runSafeguardingReconciliation(accountId:ID!,assetMinor:String!,asOf:String!): ID!
    openChargeback(paymentIntentId:ID!,amountMinor:String!,idempotencyKey:String!,reason:String!): ID!
    requestTaxRule(jurisdictionId:ID!,key:String!,basis:String!,rateNumerator:String!,rateDenominator:String!,roundingRule:String!,effectiveFrom:String!,reason:String!): ID!
    applyTaxRule(jurisdictionId:ID!,key:String!,basis:String!,rateNumerator:String!,rateDenominator:String!,roundingRule:String!,effectiveFrom:String!,approvalId:ID!): ID!
    assessSettlementTax(settlementId:ID!,taxRuleId:ID!,idempotencyKey:String!): ID!
    requestLedgerAdjustment(accountId:ID!,amountMinor:String!,direction:String!,reasonCode:String!,evidence:String!): ID!
    applyLedgerAdjustment(adjustmentId:ID!,approvalId:ID!,idempotencyKey:String!): ID!
    runRetentionDryRun(policyId:ID!,windowFrom:String!,windowTo:String!): ID!
    requestRetentionExecution(executionId:ID!,reason:String!): ID!
    applyRetentionExecution(executionId:ID!,approvalId:ID!): Boolean!
    requestDataExport(type:String!,classification:String!,scope:String!,expiresAt:String!): ID!
    applyApprovedDataExport(exportId:ID!,approvalId:ID!): Boolean!
  }
`;
    sportsbookFullResolvers = { Query: { operatorSessionAssured: (_r, _a, context) => hasOperatorMfaAssurance(context.session), fullStraightSettlementPlan: async (_r, a, context) => {
      const tenantId = await requireTenant(context, "canManageRisk");
      return JSON.stringify(await getFullStraightPlan(context.prisma, tenantId, context.session.itemId, a.wagerId, context.session));
    } }, Mutation: {
      bootstrapOperatorAdmin: async (_r, a, context) => {
        if (!/^\S+@\S+\.\S+$/.test(a.email) || String(a.password).length < 12 || String(a.name).trim().length < 2) throw new Error("INVALID_INITIAL_ADMIN");
        return context.transaction(async (txContext) => {
          await txContext.prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('openfront-initial-admin'))`;
          if (await operatorUsersExist(txContext.prisma)) throw new Error("INITIAL_ADMIN_ALREADY_EXISTS");
          const role = await txContext.sudo().query.Role.createOne({ data: { name: "Admin", canSeeOtherPeople: true, canEditOtherPeople: true, canManagePeople: true, canManageRoles: true, canAccessDashboard: true, canManageOnboarding: true, canManageSportsbook: true, canTrade: true, canManageRisk: true, canManageCompliance: true, canManageAml: true, canManageMarketing: true, canManageFinance: true, canManageIntegrations: true, canApproveSensitiveActions: false, canReadAudit: true }, query: "id" });
          const user = await txContext.sudo().query.User.createOne({ data: { name: String(a.name).trim(), email: String(a.email).trim().toLowerCase(), password: a.password, role: { connect: { id: role.id } } }, query: "id" });
          return user.id;
        });
      },
      beginOperatorMfaEnrollment: async (_r, _a, context) => {
        const userId = context.session?.itemId;
        if (!userId) throw new Error("AUTHENTICATION_REQUIRED");
        const user = await context.prisma.user.findUnique({ where: { id: userId }, include: { role: true } });
        if (!user || !user.role || !["canManagePeople", "canManageRoles", "canManageOnboarding", "canManageSportsbook", "canTrade", "canManageRisk", "canManageCompliance", "canManageFinance", "canManageIntegrations", "canManageMarketing", "canManageAml", "canReadOperations", "canApproveSensitiveActions", "canReadAudit"].some((capability) => Boolean(user.role[capability]))) throw new Error("OPERATOR_ACCOUNT_REQUIRED");
        if (user.operatorMfaEnabled) throw new Error("MFA_ALREADY_ENROLLED_STEP_UP_REQUIRED");
        const secret2 = generateTotpSecret(), uri = staffTotpUri(user.email, secret2);
        await context.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
          const current = await tx.user.findUnique({ where: { id: user.id } });
          if (!current || current.operatorMfaEnabled) throw new Error("MFA_ALREADY_ENROLLED_STEP_UP_REQUIRED");
          await tx.user.update({ where: { id: user.id }, data: { operatorMfaSecret: encryptTotpSecret(secret2) } });
          if (user.tenantId) await appendAudit(tx, user.tenantId, user.id, "operator.mfa_enrollment_started", "User", user.id, "OPERATOR_SECURITY", {});
        });
        return { secret: secret2, uri };
      },
      completeOperatorMfaEnrollment: async (_r, a, context) => {
        const userId = context.session?.itemId;
        if (!userId) throw new Error("AUTHENTICATION_REQUIRED");
        const recoveryCodes = Array.from({ length: 8 }, () => `${(0, import_node_crypto14.randomBytes)(4).toString("hex").slice(0, 4)}-${(0, import_node_crypto14.randomBytes)(4).toString("hex").slice(0, 4)}`.toUpperCase()), recoveryHashes = recoveryCodes.map((code) => evidenceHash(code));
        const result = await context.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
          const current = await tx.user.findUnique({ where: { id: userId }, include: { role: true } });
          if (!current || current.operatorMfaEnabled || !current.operatorMfaSecret) throw new Error(current?.operatorMfaEnabled ? "MFA_ALREADY_ENROLLED" : "MFA_ENROLLMENT_REQUIRED");
          if (current.operatorMfaLockedUntil && current.operatorMfaLockedUntil > /* @__PURE__ */ new Date()) throw new Error("MFA_TEMPORARILY_LOCKED");
          if (!current.role || !["canManagePeople", "canManageRoles", "canManageOnboarding", "canManageSportsbook", "canTrade", "canManageRisk", "canManageCompliance", "canManageFinance", "canManageIntegrations", "canManageMarketing", "canManageAml", "canReadOperations", "canApproveSensitiveActions", "canReadAudit"].some((capability) => Boolean(current.role[capability]))) throw new Error("OPERATOR_ACCOUNT_REQUIRED");
          if (!verifyTotp(decryptTotpSecret(current.operatorMfaSecret), String(a.code))) {
            const attempts = Number(current.operatorMfaFailedAttempts ?? 0) + 1;
            await tx.user.update({ where: { id: current.id }, data: { operatorMfaFailedAttempts: attempts, operatorMfaLockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 6e4) : null } });
            return { user: null };
          }
          const updated = await tx.user.update({ where: { id: current.id }, data: { operatorMfaEnabled: true, operatorMfaRecoveryHashes: recoveryHashes, operatorMfaEnrolledAt: /* @__PURE__ */ new Date(), operatorMfaFailedAttempts: 0, operatorMfaLockedUntil: null } });
          if (updated.tenantId) await appendAudit(tx, updated.tenantId, updated.id, "operator.mfa_enabled", "User", updated.id, "OPERATOR_SECURITY", { recoveryCodeCount: recoveryCodes.length });
          return { user: updated };
        });
        if (!result.user) throw new Error("INVALID_MFA_CODE");
        const sessionToken = await startOperatorMfaSession(context, result.user.id);
        return { enabled: true, recoveryCodes, sessionToken };
      },
      // Replace every recovery code (old ones stop working). Requires a verified session AND a fresh authenticator code, never a recovery code.
      regenerateOperatorMfaRecoveryCodes: async (_r, a, context) => {
        const userId = context.session?.itemId;
        if (!userId) throw new Error("AUTHENTICATION_REQUIRED");
        if (!hasOperatorMfaAssurance(context.session)) throw new Error("MFA_STEP_UP_REQUIRED");
        const supplied = String(a.code ?? "").trim();
        if (!/^\d{6}$/.test(supplied)) throw new Error("AUTHENTICATOR_CODE_REQUIRED");
        const recoveryCodes = Array.from({ length: 8 }, () => `${(0, import_node_crypto14.randomBytes)(4).toString("hex").slice(0, 4)}-${(0, import_node_crypto14.randomBytes)(4).toString("hex").slice(0, 4)}`.toUpperCase());
        const ok = await context.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
          const user = await tx.user.findUnique({ where: { id: userId } });
          if (!user?.operatorMfaEnabled || !user.operatorMfaSecret) throw new Error("MFA_NOT_ENROLLED");
          const now = /* @__PURE__ */ new Date();
          if (user.operatorMfaLockedUntil && user.operatorMfaLockedUntil > now) throw new Error("MFA_TEMPORARILY_LOCKED");
          if (!verifyTotp(decryptTotpSecret(user.operatorMfaSecret), supplied)) {
            const attempts = Number(user.operatorMfaFailedAttempts ?? 0) + 1;
            await tx.user.update({ where: { id: user.id }, data: { operatorMfaFailedAttempts: attempts, operatorMfaLockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 6e4) : null } });
            return false;
          }
          await tx.user.update({ where: { id: user.id }, data: { operatorMfaRecoveryHashes: recoveryCodes.map((code) => evidenceHash(code)), operatorMfaFailedAttempts: 0, operatorMfaLockedUntil: null } });
          if (user.tenantId) await appendAudit(tx, user.tenantId, user.id, "operator.mfa_recovery_codes_regenerated", "User", user.id, "OPERATOR_SECURITY", { recoveryCodeCount: recoveryCodes.length });
          return true;
        });
        if (!ok) throw new Error("INVALID_MFA_CODE");
        return recoveryCodes;
      },
      verifyOperatorMfaSession: async (_r, a, context) => {
        const userId = context.session?.itemId;
        if (!userId) throw new Error("AUTHENTICATION_REQUIRED");
        const verified = await context.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
          const user = await tx.user.findUnique({ where: { id: userId } });
          if (!user?.operatorMfaEnabled || !user.operatorMfaSecret) throw new Error("MFA_NOT_ENROLLED");
          const now = /* @__PURE__ */ new Date();
          if (user.operatorMfaLockedUntil && user.operatorMfaLockedUntil > now) throw new Error("MFA_TEMPORARILY_LOCKED");
          const supplied = String(a.code ?? "").trim().toUpperCase(), hashes = Array.isArray(user.operatorMfaRecoveryHashes) ? user.operatorMfaRecoveryHashes.map(String) : [], recoveryIndex = hashes.indexOf(evidenceHash(supplied)), valid = verifyTotp(decryptTotpSecret(user.operatorMfaSecret), supplied) || recoveryIndex >= 0;
          if (!valid) {
            const attempts = Number(user.operatorMfaFailedAttempts ?? 0) + 1;
            await tx.user.update({ where: { id: user.id }, data: { operatorMfaFailedAttempts: attempts, operatorMfaLockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 6e4) : null } });
            return null;
          }
          if (recoveryIndex >= 0) hashes.splice(recoveryIndex, 1);
          await tx.user.update({ where: { id: user.id }, data: { operatorMfaFailedAttempts: 0, operatorMfaLockedUntil: null, ...recoveryIndex >= 0 ? { operatorMfaRecoveryHashes: hashes } : {} } });
          if (user.tenantId) await appendAudit(tx, user.tenantId, user.id, "operator.mfa_verified", "User", user.id, recoveryIndex >= 0 ? "RECOVERY_CODE" : "TOTP", {});
          return user.id;
        });
        if (!verified) throw new Error("INVALID_MFA_CODE");
        return startOperatorMfaSession(context, verified);
      },
      sendUserPasswordResetLink: async (_r, a, context) => {
        const email = String(a.email ?? "").trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(email)) return true;
        const user = await context.prisma.user.findUnique({ where: { email } });
        if (!user) return true;
        const token = (0, import_node_crypto14.randomBytes)(32).toString("base64url"), digest = evidenceHash(token);
        await context.prisma.user.update({ where: { id: user.id }, data: { passwordResetToken: digest, passwordResetIssuedAt: /* @__PURE__ */ new Date() } });
        void sendPasswordResetEmail(token, email).catch(() => console.error("Operator password reset email could not be sent."));
        return true;
      },
      redeemUserPasswordResetToken: async (_r, a, context) => {
        const email = String(a.email ?? "").trim().toLowerCase(), token = String(a.token ?? ""), password2 = String(a.password ?? "");
        if (password2.length < 12) return { code: "WEAK_PASSWORD", message: "Use at least 12 characters." };
        const digest = evidenceHash(token), invalid = { code: "INVALID_TOKEN", message: "The reset token is invalid or expired." };
        if (!token) return invalid;
        const redeemed = await context.transaction(async (txContext) => {
          const rows = await txContext.prisma.$queryRaw`SELECT id FROM "User" WHERE email = ${email} FOR UPDATE`, id = rows?.[0]?.id;
          if (!id) return false;
          const redeemedAt = /* @__PURE__ */ new Date(), claimed = await txContext.prisma.user.updateMany({ where: { id, passwordResetToken: digest, passwordResetIssuedAt: { gte: new Date(redeemedAt.getTime() - 30 * 6e4) } }, data: { passwordResetToken: null, passwordResetRedeemedAt: redeemedAt } });
          if (claimed.count !== 1) return false;
          await txContext.sudo().query.User.updateOne({ where: { id }, data: { password: password2 }, query: "id" });
          return true;
        });
        return redeemed ? { code: null, message: "Password reset complete." } : invalid;
      },
      setEventTradingState: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        if (!allowedEventStates.has(a.status)) throw new Error("INVALID_EVENT_STATUS");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const event = await tx.event.findFirst({ where: { id: a.eventId, tenantId } });
          if (!event) throw new Error("Not found");
          assertEventTradingTransition(event.status, a.status);
          assertEventTransition(event.status, a.status);
          if (a.clockSeconds !== void 0 && a.clockSeconds !== null && (!Number.isSafeInteger(a.clockSeconds) || a.clockSeconds < 0 || a.clockSeconds > 2147483647)) throw new Error("INVALID_CLOCK_SECONDS");
          const nextPhase = a.livePhase ?? event.livePhase, nextClock = a.clockSeconds ?? event.clockSeconds;
          if (event.status === a.status && event.livePhase === nextPhase && (event.clockSeconds ?? null) === (nextClock ?? null)) return true;
          const updated = await tx.event.updateMany({ where: { id: event.id, tenantId, status: event.status, version: event.version }, data: { status: a.status, livePhase: nextPhase, clockSeconds: nextClock, version: Number(event.version ?? 0) + 1 } });
          if (updated.count !== 1) throw new Error("STALE_EVENT_STATE");
          if (["SUSPENDED", "ENDED", "CANCELLED"].includes(a.status)) {
            const marketStatus = a.status === "SUSPENDED" ? "SUSPENDED" : "CLOSED", now = /* @__PURE__ */ new Date();
            const openMarkets = await tx.market.findMany({ where: { tenantId, eventId: event.id, status: "OPEN" }, select: { id: true, version: true } });
            for (const market of openMarkets) {
              const closed = await tx.market.updateMany({ where: { id: market.id, tenantId, status: "OPEN", version: market.version }, data: { status: marketStatus, version: Number(market.version ?? 0) + 1 } });
              if (closed.count !== 1) throw new Error("STALE_MARKET_STATE");
              await tx.tradingStatusChange.create({ data: { tenantId, scopeType: "MARKET", scopeId: market.id, fromStatus: "OPEN", toStatus: marketStatus, reason: `Event ${String(a.status).toLowerCase()} \xB7 ${a.reason}`, source: "EVENT", actorId: context.session.itemId, effectiveAt: now } });
            }
          }
          await tx.tradingStatusChange.create({ data: { tenantId, scopeType: "EVENT", scopeId: event.id, fromStatus: event.status, toStatus: a.status, reason: a.reason, source: "OPERATOR", actorId: context.session.itemId, effectiveAt: /* @__PURE__ */ new Date() } });
          await appendAudit(tx, tenantId, context.session.itemId, "event.status_changed", "Event", event.id, a.reason, { from: event.status, to: a.status, livePhase: a.livePhase, clockSeconds: a.clockSeconds });
          return true;
        });
      },
      createCompetitionSeason: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade"), startsAt = await operatorInstant(context, tenantId, a.startsAt, "STARTS_AT"), endsAt = await operatorInstant(context, tenantId, a.endsAt, "ENDS_AT");
        if (startsAt >= endsAt) throw new Error("INVALID_SEASON");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const competition = await tx.competition.findFirst({ where: { id: a.competitionId, tenantId } });
          if (!competition) throw new Error("Not found");
          const season = await tx.season.create({ data: { tenantId, competitionId: competition.id, key: a.key, name: a.name, startsAt, endsAt, status: startsAt <= /* @__PURE__ */ new Date() ? "ACTIVE" : "SCHEDULED" } });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.season_created", "Season", season.id, "OPERATOR_ENTRY", { competitionId: competition.id, key: a.key, startsAt, endsAt });
          return season.id;
        });
      },
      createCatalogVenue: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const row = await tx.venue.create({ data: { tenantId, key: a.key, name: a.name, countryCode: a.countryCode, timezone: a.timezone, address: {}, status: "ACTIVE" } });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.venue_created", "Venue", row.id, "OPERATOR_ENTRY", { key: a.key, countryCode: a.countryCode });
          return row.id;
        });
      },
      /** Operator catalog entry for a sport or competition, with the same key/name rules as other reference data. */
      createCatalogSport: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        const key2 = String(a.key ?? "").trim().toLowerCase(), name = String(a.name ?? "").trim();
        if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(key2)) throw new Error("INVALID_CATALOG_KEY");
        if (!name || name.length > 120) throw new Error("INVALID_CATALOG_NAME");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          if (await tx.sport.findFirst({ where: { tenantId, key: key2 }, select: { id: true } })) throw new Error("CATALOG_KEY_EXISTS");
          const row = await tx.sport.create({ data: { tenantId, key: key2, name, active: true } });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.sport_created", "Sport", row.id, "OPERATOR_ENTRY", { key: key2 });
          return row.id;
        });
      },
      createCatalogCompetition: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        const key2 = String(a.key ?? "").trim().toLowerCase(), name = String(a.name ?? "").trim(), timezone = String(a.timezone ?? "").trim();
        if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(key2)) throw new Error("INVALID_CATALOG_KEY");
        if (!name || name.length > 120) throw new Error("INVALID_CATALOG_NAME");
        try {
          new Intl.DateTimeFormat("en-US", { timeZone: timezone });
        } catch {
          throw new Error("INVALID_TIMEZONE");
        }
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const sport = await tx.sport.findFirst({ where: { id: a.sportId, tenantId, active: true }, select: { id: true } });
          if (!sport) throw new Error("SPORT_NOT_FOUND");
          if (await tx.competition.findFirst({ where: { tenantId, sportId: sport.id, key: key2 }, select: { id: true } })) throw new Error("CATALOG_KEY_EXISTS");
          const row = await tx.competition.create({ data: { tenantId, sportId: sport.id, key: key2, name, timezone, status: "ACTIVE" } });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.competition_created", "Competition", row.id, "OPERATOR_ENTRY", { key: key2, sportId: sport.id });
          return row.id;
        });
      },
      createCatalogCompetitor: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          if (await tx.competitor.findFirst({ where: { tenantId, key: a.key }, select: { id: true } })) throw new Error("CATALOG_KEY_EXISTS");
          const row = await tx.competitor.create({ data: { tenantId, key: a.key, name: a.name, status: "ACTIVE" } });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.competitor_created", "Competitor", row.id, "OPERATOR_ENTRY", { key: a.key });
          return row.id;
        });
      },
      createCatalogStage: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        const key2 = String(a.key ?? "").trim().toLowerCase(), name = String(a.name ?? "").trim();
        if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(key2)) throw new Error("INVALID_CATALOG_KEY");
        if (!name || name.length > 120) throw new Error("INVALID_CATALOG_NAME");
        if (!Number.isSafeInteger(a.sortOrder) || a.sortOrder < 0 || a.sortOrder > 1e4) throw new Error("INVALID_SORT_ORDER");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const season = await tx.season.findFirst({ where: { id: a.seasonId, tenantId, status: { not: "CANCELLED" } }, select: { id: true } });
          if (!season) throw new Error("SEASON_NOT_FOUND");
          if (await tx.competitionStage.findFirst({ where: { tenantId, seasonId: season.id, key: key2 }, select: { id: true } })) throw new Error("CATALOG_KEY_EXISTS");
          const row = await tx.competitionStage.create({ data: { tenantId, seasonId: season.id, key: key2, name, sortOrder: a.sortOrder, status: "SCHEDULED" } });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.stage_created", "CompetitionStage", row.id, "OPERATOR_ENTRY", { seasonId: season.id, key: key2, sortOrder: a.sortOrder });
          return row.id;
        });
      },
      /** Activate/deactivate catalog reference data. Seasons cancel only when no event references them; stages toggle ACTIVE/COMPLETE. */
      setCatalogReferenceStatus: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        const type = String(a.type ?? "").trim().toUpperCase(), reason = String(a.reason ?? "").trim(), active = a.active === true;
        const models2 = { SPORT: { model: "sport", target: "Sport" }, COMPETITION: { model: "competition", target: "Competition" }, VENUE: { model: "venue", target: "Venue" }, COMPETITOR: { model: "competitor", target: "Competitor" }, SEASON: { model: "season", target: "Season" }, STAGE: { model: "competitionStage", target: "CompetitionStage" } };
        const spec = models2[type];
        if (!spec) throw new Error("INVALID_REFERENCE_TYPE");
        if (reason.length < 3 || reason.length > 500) throw new Error("REASON_REQUIRED");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const row = await tx[spec.model].findFirst({ where: { id: a.id, tenantId } });
          if (!row) throw new Error("Not found");
          let from, to, data;
          if (type === "SPORT") {
            from = row.active ? "ACTIVE" : "INACTIVE";
            to = active ? "ACTIVE" : "INACTIVE";
            data = { active };
          } else if (type === "SEASON") {
            from = String(row.status ?? "SCHEDULED");
            to = active ? "ACTIVE" : "CANCELLED";
            if (!active && from !== "CANCELLED" && await tx.event.count({ where: { tenantId, seasonId: row.id } })) throw new Error("SEASON_IN_USE");
            data = { status: to };
          } else if (type === "STAGE") {
            from = String(row.status ?? "SCHEDULED");
            to = active ? "ACTIVE" : "COMPLETE";
            data = { status: to };
          } else {
            from = String(row.status ?? "ACTIVE");
            to = active ? "ACTIVE" : "INACTIVE";
            data = { status: to };
          }
          if (from === to) return true;
          await tx[spec.model].update({ where: { id: row.id }, data });
          await appendAudit(tx, tenantId, context.session.itemId, active ? "catalog.reference_activated" : "catalog.reference_deactivated", spec.target, row.id, reason, { type, from, to });
          return true;
        });
      },
      attachEventParticipant: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const [event, competitor] = await Promise.all([tx.event.findFirst({ where: { id: a.eventId, tenantId } }), tx.competitor.findFirst({ where: { id: a.competitorId, tenantId } })]);
          if (!event || !competitor) throw new Error("Not found");
          const row = await tx.eventParticipant.create({ data: { tenantId, eventId: event.id, competitorId: competitor.id, role: a.role, sortOrder: a.sortOrder } });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.participant_attached", "Event", event.id, "OPERATOR_ENTRY", { participantId: row.id, competitorId: competitor.id, role: a.role });
          return row.id;
        });
      },
      rescheduleEvent: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade"), startAt = await operatorInstant(context, tenantId, a.startAt, "START_AT");
        if (Number.isNaN(startAt.getTime())) throw new Error("INVALID_START");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const event = await tx.event.findFirst({ where: { id: a.eventId, tenantId } });
          if (!event) throw new Error("Not found");
          await tx.eventScheduleChange.create({ data: { tenantId, eventId: event.id, fromStartAt: event.startAt, toStartAt: startAt, reasonCode: a.reason, source: "OPERATOR", actorId: context.session.itemId, evidenceHash: evidenceHash({ eventId: event.id, from: event.startAt, to: startAt, reason: a.reason }) } });
          await tx.event.update({ where: { id: event.id }, data: { startAt, version: { increment: 1 } } });
          await tx.market.updateMany({ where: { tenantId, eventId: event.id, status: "OPEN" }, data: { status: "SUSPENDED", version: { increment: 1 } } });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.event_rescheduled", "Event", event.id, a.reason, { from: event.startAt, to: startAt });
          return true;
        });
      },
      createEventMarket: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade"), parameters = object(a.parameters, "INVALID_PARAMETERS"), selections = object(a.selections, "INVALID_SELECTIONS");
        if (!Array.isArray(selections.items) || selections.items.length < 2) throw new Error("INVALID_SELECTIONS");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${a.eventId} AND tenant = ${tenantId} FOR UPDATE`;
          const [event, definition] = await Promise.all([tx.event.findFirst({ where: { id: a.eventId, tenantId } }), tx.marketDefinition.findFirst({ where: { tenantId, key: a.definitionKey, status: "ACTIVE" }, orderBy: { version: "desc" } })]);
          if (!event || !definition) throw new Error("Not found");
          assertEventAllowsNewMarket(event.status);
          const market = await tx.market.create({ data: { tenantId, eventId: event.id, definitionId: definition.id, definitionKey: definition.key, parameters, tradingMode: a.tradingMode, line: String(parameters.line ?? ""), cashOutEnabled: a.cashOutEnabled, status: "OPEN", version: 1 } });
          await tx.selection.createMany({ data: selections.items.map((item) => ({ tenantId, marketId: market.id, key: String(item.key), label: String(item.label), status: "OPEN" })) });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.market_created", "Market", market.id, "OPERATOR_ENTRY", { eventId: event.id, definitionId: definition.id, parameters, tradingMode: a.tradingMode, cashOutEnabled: a.cashOutEnabled, selections: selections.items });
          return market.id;
        });
      },
      // Staff-triggered price pull (no scheduler, per AGENTS.md); returns the run summary as JSON.
      syncOddsFeed: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        await context.prisma.$transaction(async (tx) => assertCurrentActor(tx, context, tenantId, "canTrade"));
        return JSON.stringify(await syncTheOddsApi(context.prisma, { tenantId, connectionId: String(a.connectionId), sport: String(a.sport), actorId: context.session.itemId }, { normalize: normalizeCanonicalInTx, appendAudit }));
      },
      mapProviderEntity: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const connection = await tx.providerConnection.findFirst({ where: { id: a.connectionId, tenantId } });
          if (!connection) throw new Error("Not found");
          const row = await tx.providerEntityMapping.create({ data: { tenantId, providerConnectionId: connection.id, entityType: a.entityType, externalId: a.externalId, canonicalType: a.canonicalType, canonicalId: a.canonicalId, confidence: a.confidence, status: "APPROVED" } });
          await appendAudit(tx, tenantId, context.session.itemId, "catalog.provider_mapped", "ProviderEntityMapping", row.id, "OPERATOR_REVIEW", { connectionId: connection.id, externalId: a.externalId, canonicalType: a.canonicalType, canonicalId: a.canonicalId, confidence: a.confidence });
          return row.id;
        });
      },
      requestTraderOverride: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        const expiresAt = await operatorInstant(context, tenantId, a.expiresAt, "EXPIRES_AT");
        if (Number.isNaN(expiresAt.getTime()) || expiresAt <= /* @__PURE__ */ new Date()) throw new Error("INVALID_EXPIRY");
        if (a.targetType !== "MARKET" || a.overrideType !== "STATUS") throw new Error("OVERRIDE_TYPE_UNSUPPORTED");
        const value = object(a.value, "INVALID_OVERRIDE_VALUE");
        if (!["SUSPENDED", "CLOSED"].includes(value.status)) throw new Error("INVALID_OVERRIDE");
        const target = await context.prisma.market.findFirst({ where: { id: a.targetId, tenantId }, select: { id: true, status: true } });
        if (target && !["OPEN", "SUSPENDED"].includes(String(target.status))) throw new Error("MARKET_NOT_OPEN");
        if (!target) throw new Error("Not found");
        if (a.targetType === "MARKET" && a.overrideType === "STATUS" && value.status === "OPEN") throw new Error("TRADING_REOPENING_REQUIRES_REVIEWED_POLICY");
        const payloadHash = evidenceHash({ targetType: a.targetType, targetId: a.targetId, overrideType: a.overrideType, value, expiresAt });
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canTrade");
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `TRADER_OVERRIDE:${a.targetType}:${a.targetId}:${a.overrideType}`, payloadHash, ...approvalReview({ targetType: a.targetType, targetId: a.targetId, overrideType: a.overrideType, value, expiresAt }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          const override = await tx.traderOverride.create({ data: { tenantId, targetType: a.targetType, targetId: a.targetId, overrideType: a.overrideType, value, reasonCode: a.reason, startsAt: /* @__PURE__ */ new Date(), expiresAt, status: "PENDING", requesterId: context.session.itemId, approvalRequestId: approval.id } });
          await appendAudit(tx, tenantId, context.session.itemId, "trading.override_requested", "TraderOverride", override.id, a.reason, { approvalId: approval.id, payloadHash });
          return override.id;
        });
      },
      applyTraderOverride: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canTrade");
        return context.prisma.$transaction(async (tx) => {
          const now = /* @__PURE__ */ new Date(), row = await tx.traderOverride.findFirst({ where: { id: a.overrideId, tenantId, status: "PENDING" } });
          if (!row?.approvalRequestId) throw new Error("Not found");
          if (!(row.expiresAt instanceof Date) || row.expiresAt <= now) throw new Error("OVERRIDE_EXPIRED");
          if (row.targetType !== "MARKET" || row.overrideType !== "STATUS") throw new Error("OVERRIDE_TYPE_UNSUPPORTED");
          if (row.targetType === "MARKET" && row.overrideType === "STATUS" && row.value?.status === "OPEN") throw new Error("TRADING_REOPENING_REQUIRES_REVIEWED_POLICY");
          const payloadHash = evidenceHash({ targetType: row.targetType, targetId: row.targetId, overrideType: row.overrideType, value: row.value, expiresAt: row.expiresAt });
          await approved(tx, context, "canTrade", tenantId, a.approvalId, `TRADER_OVERRIDE:${row.targetType}:${row.targetId}:${row.overrideType}`, payloadHash);
          const claimed = await tx.traderOverride.updateMany({ where: { id: row.id, tenantId, status: "PENDING", expiresAt: { gt: now } }, data: { status: "ACTIVE", startsAt: now } });
          if (claimed.count !== 1) throw new Error("OVERRIDE_EXPIRED");
          {
            const value = row.value;
            if (!["SUSPENDED", "CLOSED"].includes(value?.status)) throw new Error("INVALID_OVERRIDE");
            const market = await tx.market.updateMany({ where: { id: row.targetId, tenantId, status: { in: ["OPEN", "SUSPENDED"] } }, data: { status: value.status, version: { increment: 1 } } });
            if (market.count !== 1) throw new Error("MARKET_NOT_OPEN");
          }
          await appendAudit(tx, tenantId, context.session.itemId, "trading.override_applied", "TraderOverride", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash });
          return true;
        });
      },
      requestCorrelationRule: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageRisk");
        if (!["ALLOW", "DENY", "PROVIDER_PRICE_REQUIRED"].includes(a.decision) || a.leftMarketId === a.rightMarketId) throw new Error("INVALID_CORRELATION_RULE");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageRisk");
          const markets = await tx.market.count({ where: { tenantId, id: { in: [a.leftMarketId, a.rightMarketId] } } });
          if (markets !== 2) throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "CORRELATION_RULE", groupKey: a.groupKey, sportKey: a.sportKey, leftMarketId: a.leftMarketId, rightMarketId: a.rightMarketId, decision: a.decision });
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `CORRELATION_RULE:${a.groupKey}:${a.leftMarketId}:${a.rightMarketId}:${a.decision}`, payloadHash, ...approvalReview({ action: "CORRELATION_RULE", groupKey: a.groupKey, sportKey: a.sportKey, leftMarketId: a.leftMarketId, rightMarketId: a.rightMarketId, decision: a.decision }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          await appendAudit(tx, tenantId, context.session.itemId, "correlation.rule_requested", "ApprovalRequest", approval.id, a.reason, { payloadHash });
          return approval.id;
        });
      },
      applyCorrelationRule: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageRisk");
        return context.prisma.$transaction(async (tx) => {
          const payloadHash = evidenceHash({ action: "CORRELATION_RULE", groupKey: a.groupKey, sportKey: a.sportKey, leftMarketId: a.leftMarketId, rightMarketId: a.rightMarketId, decision: a.decision });
          await approved(tx, context, "canManageRisk", tenantId, a.approvalId, `CORRELATION_RULE:${a.groupKey}:${a.leftMarketId}:${a.rightMarketId}:${a.decision}`, payloadHash);
          let group = await tx.correlationGroup.findFirst({ where: { tenantId, key: a.groupKey, status: "ACTIVE" }, orderBy: { version: "desc" } });
          if (!group) group = await tx.correlationGroup.create({ data: { tenantId, key: a.groupKey, name: a.groupKey.replaceAll("-", " "), sportKey: a.sportKey, status: "ACTIVE", version: 1 } });
          const existing = await tx.correlationRule.findFirst({ where: { tenantId, groupId: group.id, leftPattern: { equals: { marketId: a.leftMarketId } }, rightPattern: { equals: { marketId: a.rightMarketId } } } });
          if (existing) throw new Error("CORRELATION_RULE_EXISTS");
          const rule = await tx.correlationRule.create({ data: { tenantId, groupId: group.id, leftPattern: { marketId: a.leftMarketId }, rightPattern: { marketId: a.rightMarketId }, decision: a.decision, reasonCode: "DUAL_APPROVED", priority: 100 } });
          await appendAudit(tx, tenantId, context.session.itemId, "correlation.rule_applied", "CorrelationRule", rule.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash });
          return rule.id;
        });
      },
      runTradingReplay: async (_r, _a, context) => {
        await requireTenant(context, "canManageIntegrations");
        throw new Error("DETERMINISTIC_REPLAY_COMPARISON_NOT_IMPLEMENTED");
      },
      requestLegalEntity: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook");
        if (!/^[A-Z]{2}$|^UNCONFIGURED$/.test(a.countryCode) || !a.registrationReference) throw new Error("INVALID_LEGAL_ENTITY");
        const payloadHash = evidenceHash({ action: "LEGAL_ENTITY", name: a.name, countryCode: a.countryCode, registrationReference: a.registrationReference });
        return (await context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
          return tx.approvalRequest.create({ data: { tenantId, action: `LEGAL_ENTITY:${a.countryCode}:${a.registrationReference}`, payloadHash, ...approvalReview({ action: "LEGAL_ENTITY", name: a.name, countryCode: a.countryCode, registrationReference: a.registrationReference }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
        })).id;
      },
      applyLegalEntity: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), payloadHash = evidenceHash({ action: "LEGAL_ENTITY", name: a.name, countryCode: a.countryCode, registrationReference: a.registrationReference });
        return context.prisma.$transaction(async (tx) => {
          await approved(tx, context, "canManageSportsbook", tenantId, a.approvalId, `LEGAL_ENTITY:${a.countryCode}:${a.registrationReference}`, payloadHash);
          const row = await tx.legalEntity.create({ data: { tenantId, name: a.name, countryCode: a.countryCode, registrationReference: a.registrationReference, status: "PENDING" } });
          await appendAudit(tx, tenantId, context.session.itemId, "legal_entity.configured", "LegalEntity", row.id, "DUAL_APPROVED_EXTERNAL_VALIDATION_PENDING", { approvalId: a.approvalId, payloadHash });
          return row.id;
        });
      },
      createJurisdictionPolicyDraft: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), document = object(a.policyDocument, "INVALID_POLICY_DOCUMENT"), effectiveFrom = await operatorInstant(context, tenantId, a.effectiveFrom, "EFFECTIVE_FROM");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
          const jurisdiction = await tx.jurisdiction.findUnique({ where: { id: a.jurisdictionId } });
          if (!jurisdiction) throw new Error("Not found");
          const version = await tx.jurisdictionPolicyVersion.count({ where: { tenantId, jurisdictionId: jurisdiction.id } }) + 1, evidence = evidenceHash({ jurisdictionId: jurisdiction.id, authorityCitation: a.authorityCitation, document, effectiveFrom, version }), row = await tx.jurisdictionPolicyVersion.create({ data: { tenantId, jurisdictionId: jurisdiction.id, version, authorityCitation: a.authorityCitation, policyDocument: document, effectiveFrom, status: "DRAFT", evidenceHash: evidence } });
          await appendAudit(tx, tenantId, context.session.itemId, "jurisdiction_policy.drafted", "JurisdictionPolicyVersion", row.id, "OPERATOR_DRAFT", { evidenceHash: evidence });
          return row.id;
        });
      },
      requestJurisdictionActivation: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook");
        if (!/^[a-f0-9]{64}$/i.test(a.externalEvidenceHash)) throw new Error("EXTERNAL_EVIDENCE_HASH_REQUIRED");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
          const [policy, scope] = await Promise.all([tx.jurisdictionPolicyVersion.findFirst({ where: { id: a.policyId, tenantId, status: "DRAFT" } }), tx.operatorJurisdiction.findFirst({ where: { id: a.operatorJurisdictionId, tenantId, status: "PENDING" } })]);
          if (!policy || !scope || policy.jurisdictionId !== scope.jurisdictionId) throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "JURISDICTION_ACTIVATION", policyId: policy.id, operatorJurisdictionId: scope.id, policyEvidenceHash: policy.evidenceHash, externalEvidenceHash: a.externalEvidenceHash });
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `JURISDICTION_ACTIVATION:${policy.id}:${scope.id}`, payloadHash, ...approvalReview({ action: "JURISDICTION_ACTIVATION", policyId: policy.id, operatorJurisdictionId: scope.id, policyVersion: policy.version, authorityCitation: policy.authorityCitation, policyEvidenceHash: policy.evidenceHash, externalEvidenceHash: a.externalEvidenceHash }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          return approval.id;
        });
      },
      applyJurisdictionActivation: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook");
        return context.prisma.$transaction(async (tx) => {
          const [policy, scope] = await Promise.all([tx.jurisdictionPolicyVersion.findFirst({ where: { id: a.policyId, tenantId, status: "DRAFT" } }), tx.operatorJurisdiction.findFirst({ where: { id: a.operatorJurisdictionId, tenantId, status: "PENDING" } })]);
          if (!policy || !scope) throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "JURISDICTION_ACTIVATION", policyId: policy.id, operatorJurisdictionId: scope.id, policyEvidenceHash: policy.evidenceHash, externalEvidenceHash: a.externalEvidenceHash });
          await approved(tx, context, "canManageSportsbook", tenantId, a.approvalId, `JURISDICTION_ACTIVATION:${policy.id}:${scope.id}`, payloadHash);
          await tx.jurisdictionPolicyVersion.updateMany({ where: { tenantId, jurisdictionId: policy.jurisdictionId, status: "ACTIVE" }, data: { status: "RETIRED", effectiveTo: /* @__PURE__ */ new Date() } });
          await tx.jurisdictionPolicyVersion.update({ where: { id: policy.id }, data: { status: "ACTIVE", approvedBy: context.session.itemId, approvedAt: /* @__PURE__ */ new Date() } });
          await tx.operatorJurisdiction.update({ where: { id: scope.id }, data: { status: "ACTIVE", policyVersion: `${policy.id}:${a.externalEvidenceHash}` } });
          await appendAudit(tx, tenantId, context.session.itemId, "jurisdiction.activated", "OperatorJurisdiction", scope.id, "DUAL_APPROVED_EXTERNAL_EVIDENCE", { approvalId: a.approvalId, payloadHash, externalEvidenceHash: a.externalEvidenceHash });
          return true;
        });
      },
      requestOperatorBrand: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), domain = String(a.domain).trim().toLowerCase();
        if (!/^[a-z0-9.-]+(?::\d+)?$/.test(domain)) throw new Error("INVALID_BRAND_DOMAIN");
        const payloadHash = evidenceHash({ action: "OPERATOR_BRAND", name: a.name, domain, defaultLocale: a.defaultLocale, defaultTimezone: a.defaultTimezone });
        return (await context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
          return tx.approvalRequest.create({ data: { tenantId, action: `OPERATOR_BRAND:${domain}`, payloadHash, ...approvalReview({ action: "OPERATOR_BRAND", name: a.name, domain, defaultLocale: a.defaultLocale, defaultTimezone: a.defaultTimezone }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
        })).id;
      },
      applyOperatorBrand: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), domain = String(a.domain).trim().toLowerCase(), payloadHash = evidenceHash({ action: "OPERATOR_BRAND", name: a.name, domain, defaultLocale: a.defaultLocale, defaultTimezone: a.defaultTimezone });
        return context.prisma.$transaction(async (tx) => {
          await approved(tx, context, "canManageSportsbook", tenantId, a.approvalId, `OPERATOR_BRAND:${domain}`, payloadHash);
          const row = await tx.brand.create({ data: { tenantId, name: a.name, domain, defaultLocale: a.defaultLocale, defaultTimezone: a.defaultTimezone, supportedLocales: [a.defaultLocale], designTokens: { mode: "operator-configured" }, termsReference: "PENDING_LOCALIZED_TERMS", status: "ACTIVE" } });
          await appendAudit(tx, tenantId, context.session.itemId, "brand.created", "Brand", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash });
          return row.id;
        });
      },
      requestTenantCurrency: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook");
        if (!/^[A-Z]{3}$/.test(a.code) || a.exponent < 0 || a.exponent > 6) throw new Error("INVALID_CURRENCY");
        const payloadHash = evidenceHash({ action: "TENANT_CURRENCY", code: a.code, exponent: a.exponent, name: a.name, depositsEnabled: a.depositsEnabled, withdrawalsEnabled: a.withdrawalsEnabled, wageringEnabled: a.wageringEnabled, defaultForBrand: a.defaultForBrand });
        return (await context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
          return tx.approvalRequest.create({ data: { tenantId, action: `TENANT_CURRENCY:${a.code}`, payloadHash, ...approvalReview({ action: "TENANT_CURRENCY", code: a.code, exponent: a.exponent, name: a.name, depositsEnabled: a.depositsEnabled, withdrawalsEnabled: a.withdrawalsEnabled, wageringEnabled: a.wageringEnabled, defaultForBrand: a.defaultForBrand }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
        })).id;
      },
      applyTenantCurrency: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), payloadHash = evidenceHash({ action: "TENANT_CURRENCY", code: a.code, exponent: a.exponent, name: a.name, depositsEnabled: a.depositsEnabled, withdrawalsEnabled: a.withdrawalsEnabled, wageringEnabled: a.wageringEnabled, defaultForBrand: a.defaultForBrand });
        return context.prisma.$transaction(async (tx) => {
          await approved(tx, context, "canManageSportsbook", tenantId, a.approvalId, `TENANT_CURRENCY:${a.code}`, payloadHash);
          const currency = await tx.currencyDefinition.findUnique({ where: { code: a.code } }) ?? await tx.currencyDefinition.create({ data: { code: a.code, exponent: a.exponent, name: a.name, status: "ACTIVE" } });
          if (Number(currency.exponent) !== Number(a.exponent)) throw new Error("CURRENCY_EXPONENT_CONFLICT");
          if (currency.status !== "ACTIVE") throw new Error("CURRENCY_NOT_ACTIVE");
          if (a.defaultForBrand) await tx.tenantCurrency.updateMany({ where: { tenantId, defaultForBrand: true }, data: { defaultForBrand: false } });
          const existing = await tx.tenantCurrency.findFirst({ where: { tenantId, currencyId: currency.id } }), row = existing ? await tx.tenantCurrency.update({ where: { id: existing.id }, data: { depositsEnabled: a.depositsEnabled, withdrawalsEnabled: a.withdrawalsEnabled, wageringEnabled: a.wageringEnabled, defaultForBrand: a.defaultForBrand, status: "ACTIVE" } }) : await tx.tenantCurrency.create({ data: { tenantId, currencyId: currency.id, depositsEnabled: a.depositsEnabled, withdrawalsEnabled: a.withdrawalsEnabled, wageringEnabled: a.wageringEnabled, defaultForBrand: a.defaultForBrand, status: "ACTIVE" } });
          await appendAudit(tx, tenantId, context.session.itemId, "tenant.currency_enabled", "TenantCurrency", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash });
          return row.id;
        });
      },
      requestBrandLocale: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), brand = await context.prisma.brand.findFirst({ where: { id: a.brandId, tenantId } });
        if (!brand || !/^[a-z]{2}(?:-[A-Z]{2})?$/.test(a.locale) || a.termsContentHash.length < 32) throw new Error("INVALID_BRAND_LOCALE");
        const payloadHash = evidenceHash({ action: "BRAND_LOCALE", brandId: a.brandId, locale: a.locale, language: a.language, timezone: a.timezone, termsVersion: a.termsVersion, termsContentHash: a.termsContentHash });
        return (await context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
          return tx.approvalRequest.create({ data: { tenantId, action: `BRAND_LOCALE:${a.brandId}:${a.locale}:${a.termsVersion}`, payloadHash, ...approvalReview({ action: "BRAND_LOCALE", brandId: a.brandId, locale: a.locale, language: a.language, timezone: a.timezone, termsVersion: a.termsVersion, termsContentHash: a.termsContentHash }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
        })).id;
      },
      applyBrandLocale: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), payloadHash = evidenceHash({ action: "BRAND_LOCALE", brandId: a.brandId, locale: a.locale, language: a.language, timezone: a.timezone, termsVersion: a.termsVersion, termsContentHash: a.termsContentHash });
        return context.prisma.$transaction(async (tx) => {
          await approved(tx, context, "canManageSportsbook", tenantId, a.approvalId, `BRAND_LOCALE:${a.brandId}:${a.locale}:${a.termsVersion}`, payloadHash);
          const brand = await tx.brand.findFirst({ where: { id: a.brandId, tenantId } });
          if (!brand) throw new Error("Not found");
          const row = await tx.brandLocale.create({ data: { tenantId, brandId: brand.id, locale: a.locale, language: a.language, timezone: a.timezone, termsVersion: a.termsVersion, termsContentHash: a.termsContentHash, default: false, status: "ACTIVE" } });
          await appendAudit(tx, tenantId, context.session.itemId, "brand.locale_activated", "BrandLocale", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash });
          return row.id;
        });
      },
      requestHouseRule: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), rules2 = object(a.rules, "INVALID_RULES"), effectiveFrom = await operatorInstant(context, tenantId, a.effectiveFrom, "EFFECTIVE_FROM"), payloadHash = evidenceHash({ action: "HOUSE_RULE", name: a.name, sportKey: a.sportKey, marketDefinitionKey: a.marketDefinitionKey, rules: rules2, effectiveFrom });
        return (await context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
          return tx.approvalRequest.create({ data: { tenantId, action: `HOUSE_RULE:${a.name}`, payloadHash, ...approvalReview({ action: "HOUSE_RULE", name: a.name, sportKey: a.sportKey, marketDefinitionKey: a.marketDefinitionKey, rules: rules2, effectiveFrom }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
        })).id;
      },
      applyHouseRule: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), rules2 = object(a.rules, "INVALID_RULES"), effectiveFrom = await operatorInstant(context, tenantId, a.effectiveFrom, "EFFECTIVE_FROM"), payloadHash = evidenceHash({ action: "HOUSE_RULE", name: a.name, sportKey: a.sportKey, marketDefinitionKey: a.marketDefinitionKey, rules: rules2, effectiveFrom });
        return context.prisma.$transaction(async (tx) => {
          await approved(tx, context, "canManageSportsbook", tenantId, a.approvalId, `HOUSE_RULE:${a.name}`, payloadHash);
          const version = await tx.houseRuleVersion.count({ where: { tenantId, name: a.name } }) + 1;
          await tx.houseRuleVersion.updateMany({ where: { tenantId, name: a.name, status: "ACTIVE" }, data: { status: "RETIRED", effectiveTo: effectiveFrom } });
          const row = await tx.houseRuleVersion.create({ data: { tenantId, name: a.name, version, sportKey: a.sportKey, marketDefinitionKey: a.marketDefinitionKey, rules: rules2, semanticHash: payloadHash, effectiveFrom, status: "ACTIVE", approvalRequestId: a.approvalId } });
          await appendAudit(tx, tenantId, context.session.itemId, "house_rule.activated", "HouseRuleVersion", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash });
          return row.id;
        });
      },
      requestFeatureFlag: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), expiresAt = await operatorInstant(context, tenantId, a.expiresAt, "EXPIRES_AT"), payloadHash = evidenceHash({ action: "FEATURE_FLAG", key: a.key, description: a.description, enabled: a.enabled, scopeType: a.scopeType, scopeId: a.scopeId, expiresAt });
        return (await context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageSportsbook");
          return tx.approvalRequest.create({ data: { tenantId, action: `FEATURE_FLAG:${a.key}:${a.scopeType}:${a.scopeId}`, payloadHash, ...approvalReview({ action: "FEATURE_FLAG", key: a.key, description: a.description, enabled: a.enabled, scopeType: a.scopeType, scopeId: a.scopeId, expiresAt }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
        })).id;
      },
      applyFeatureFlag: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageSportsbook"), expiresAt = await operatorInstant(context, tenantId, a.expiresAt, "EXPIRES_AT"), payloadHash = evidenceHash({ action: "FEATURE_FLAG", key: a.key, description: a.description, enabled: a.enabled, scopeType: a.scopeType, scopeId: a.scopeId, expiresAt });
        return context.prisma.$transaction(async (tx) => {
          await approved(tx, context, "canManageSportsbook", tenantId, a.approvalId, `FEATURE_FLAG:${a.key}:${a.scopeType}:${a.scopeId}`, payloadHash);
          const existing = await tx.featureFlag.findFirst({ where: { tenantId, key: a.key, scopeType: a.scopeType, scopeId: a.scopeId } }), row = existing ? await tx.featureFlag.update({ where: { id: existing.id }, data: { description: a.description, enabled: a.enabled, expiresAt, approvalRequestId: a.approvalId, ownerId: context.session.itemId } }) : await tx.featureFlag.create({ data: { tenantId, key: a.key, description: a.description, enabled: a.enabled, scopeType: a.scopeType, scopeId: a.scopeId, safeDefault: false, ownerId: context.session.itemId, expiresAt, approvalRequestId: a.approvalId } });
          await appendAudit(tx, tenantId, context.session.itemId, "feature_flag.changed", "FeatureFlag", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash });
          return row.id;
        });
      },
      createPromotionCampaign: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageMarketing"), startsAt = await operatorInstant(context, tenantId, a.startsAt, "STARTS_AT"), endsAt = await operatorInstant(context, tenantId, a.endsAt, "ENDS_AT");
        money2(a.budgetMinor);
        if (startsAt >= endsAt) throw new Error("INVALID_PROMOTION_WINDOW");
        const economics = object(a.economics, "INVALID_ECONOMICS"), requirements = object(a.requirements, "INVALID_REQUIREMENTS"), termsHash = evidenceHash({ key: a.key, type: a.type, economics, requirements, startsAt, endsAt });
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageMarketing");
          const promotion = await tx.promotion.create({ data: { tenantId, key: a.key, name: a.name, description: a.description, type: a.type, status: "DRAFT", startsAt, endsAt, budgetMinor: a.budgetMinor, currency: a.currency, termsVersion: "operator-draft-v1", termsHash } });
          const rule = await tx.promotionRuleVersion.create({ data: { tenantId, promotionId: promotion.id, version: 1, eligibility: { kyc: "APPROVED" }, economics, wageringRequirements: requirements, abuseControls: { duplicateAccount: "DENY" }, contributionRules: { sportsbook: 100 }, status: "DRAFT", effectiveFrom: startsAt, evidenceHash: termsHash } });
          await tx.campaignBudget.create({ data: { tenantId, promotionId: promotion.id, allocatedMinor: a.budgetMinor, awardedMinor: "0", redeemedMinor: "0", forfeitedMinor: "0", currency: a.currency, version: 1, status: "ACTIVE" } });
          await appendAudit(tx, tenantId, context.session.itemId, "promotion.created", "Promotion", promotion.id, "DRAFT", { ruleId: rule.id, termsHash });
          return promotion.id;
        });
      },
      requestPromotionActivation: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageMarketing");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageMarketing");
          const p2 = await tx.promotion.findFirst({ where: { id: a.promotionId, tenantId, status: "DRAFT" } });
          if (!p2) throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "ACTIVATE_PROMOTION", promotionId: p2.id, termsHash: p2.termsHash });
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `ACTIVATE_PROMOTION:${p2.id}`, payloadHash, ...approvalReview({ action: "ACTIVATE_PROMOTION", promotionId: p2.id, termsHash: p2.termsHash, key: p2.key, name: p2.name, type: p2.type, budgetMinor: p2.budgetMinor, currency: p2.currency, startsAt: p2.startsAt, endsAt: p2.endsAt }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          await tx.promotion.update({ where: { id: p2.id }, data: { approvalRequestId: approval.id } });
          return approval.id;
        });
      },
      applyPromotionActivation: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageMarketing");
        return context.prisma.$transaction(async (tx) => {
          const p2 = await tx.promotion.findFirst({ where: { id: a.promotionId, tenantId, status: "DRAFT" } });
          if (!p2) throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "ACTIVATE_PROMOTION", promotionId: p2.id, termsHash: p2.termsHash });
          await approved(tx, context, "canManageMarketing", tenantId, a.approvalId, `ACTIVATE_PROMOTION:${p2.id}`, payloadHash);
          await tx.promotion.update({ where: { id: p2.id }, data: { status: p2.startsAt > /* @__PURE__ */ new Date() ? "SCHEDULED" : "ACTIVE" } });
          await tx.promotionRuleVersion.updateMany({ where: { tenantId, promotionId: p2.id, status: "DRAFT" }, data: { status: "ACTIVE" } });
          await appendAudit(tx, tenantId, context.session.itemId, "promotion.activated", "Promotion", p2.id, "DUAL_APPROVED", { approvalId: a.approvalId, termsHash: p2.termsHash });
          return true;
        });
      },
      requestWebhookEndpoint: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageIntegrations"), url = (await validateWebhookDestination(a.url)).toString(), eventTypes = JSON.parse(a.eventTypes);
        if (!Array.isArray(eventTypes) || !eventTypes.length || eventTypes.some((item) => typeof item !== "string")) throw new Error("INVALID_WEBHOOK_EVENTS");
        const payloadHash = evidenceHash({ action: "WEBHOOK_ENDPOINT", name: a.name, url, eventTypes, secretReference: a.secretReference });
        return (await context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageIntegrations");
          return tx.approvalRequest.create({ data: { tenantId, action: `WEBHOOK_ENDPOINT:${Buffer.from(url).toString("base64url")}`, payloadHash, ...approvalReview({ action: "WEBHOOK_ENDPOINT", name: a.name, url, eventTypes, secretReference: a.secretReference }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
        })).id;
      },
      applyWebhookEndpoint: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageIntegrations"), url = (await validateWebhookDestination(a.url)).toString(), eventTypes = JSON.parse(a.eventTypes), payloadHash = evidenceHash({ action: "WEBHOOK_ENDPOINT", name: a.name, url, eventTypes, secretReference: a.secretReference });
        return context.prisma.$transaction(async (tx) => {
          await approved(tx, context, "canManageIntegrations", tenantId, a.approvalId, `WEBHOOK_ENDPOINT:${Buffer.from(url).toString("base64url")}`, payloadHash);
          const row = await tx.webhookEndpoint.create({ data: { tenantId, name: a.name, url, secretReference: a.secretReference, eventTypes, status: "ACTIVE", failureCount: 0, approvalRequestId: a.approvalId } });
          await appendAudit(tx, tenantId, context.session.itemId, "webhook.endpoint_activated", "WebhookEndpoint", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash, url, eventTypes });
          return row.id;
        });
      },
      runAdapterCertification: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageIntegrations");
        const connection = await context.prisma.providerConnection.findFirst({ where: { id: a.connectionId, tenantId } });
        if (!connection) throw new Error("Not found");
        const secret2 = providerWebhookSecret();
        if (!secret2) throw new Error("PROVIDER_WEBHOOK_SECRET_REQUIRED");
        const adapter = installedHouseAdapter(connection, secret2);
        if (!adapter) throw new Error("CERTIFICATION_ADAPTER_UNAVAILABLE:NOT_A_HOUSE_INSTALLATION");
        const configCheck = await adapter.validateConfig(connection.configReference);
        if (!configCheck.valid) throw new Error("CERTIFICATION_CONFIG_INVALID");
        const startedAt = /* @__PURE__ */ new Date(), suite = "house-conformance-v1", inputHash = evidenceHash({ connectionId: connection.id, adapterId: connection.adapterId, adapterVersion: connection.adapterVersion, manifest: adapter.manifest(), configReference: connection.configReference, connectionRevision: new Date(connection.updatedAt).toISOString(), suite }), scenarios = [];
        const run = await context.prisma.adapterCertificationRun.create({ data: { tenantId, providerConnectionId: connection.id, adapterId: connection.adapterId, adapterVersion: connection.adapterVersion, suiteVersion: suite, scenarios: [], passed: 0, failed: 0, status: "RUNNING", inputHash, startedAt } });
        const check = async (name, fn) => {
          try {
            scenarios.push({ name, passed: await fn() });
          } catch (error) {
            scenarios.push({ name, passed: false, error: error instanceof Error ? error.message : "UNKNOWN" });
          }
        };
        await check("idempotent-replay", async () => {
          const command = { type: "record", payload: { run: run.id } }, first = await adapter.execute({}, command, `cert:${run.id}:replay`), second = await adapter.execute({}, command, `cert:${run.id}:replay`);
          return first.status === "SUCCEEDED" && first.externalRef === second.externalRef;
        });
        await check("idempotency-conflict", async () => {
          await adapter.execute({}, { type: "record", payload: { n: 1 } }, `cert:${run.id}:conflict`);
          try {
            await adapter.execute({}, { type: "record", payload: { n: 2 } }, `cert:${run.id}:conflict`);
            return false;
          } catch (error) {
            return error instanceof Error && error.message === "ADAPTER_IDEMPOTENCY_CONFLICT";
          }
        });
        await check("query-known-reference", async () => {
          const recorded = await adapter.execute({}, { type: "record" }, `cert:${run.id}:query`);
          return (await adapter.query({}, recorded.externalRef)).status === "SUCCEEDED";
        });
        await check("signed-webhook-accepted", async () => {
          const raw = Buffer.from(JSON.stringify({ id: `cert-${run.id}`, type: "conformance", occurredAt: startedAt.toISOString(), payload: {} })), timestamp8 = String(Date.now()), binding = `${tenantId}:${connection.id}`;
          return adapter.verifyWebhook(raw, new Headers({ "x-openfront-timestamp": timestamp8, "x-openfront-signature": adapter.sign(raw, timestamp8, binding) }), binding).valid;
        });
        await check("forged-webhook-rejected", async () => {
          const raw = Buffer.from("{}"), timestamp8 = String(Date.now());
          return !adapter.verifyWebhook(raw, new Headers({ "x-openfront-timestamp": timestamp8, "x-openfront-signature": "0".repeat(64) }), `${tenantId}:${connection.id}`).valid;
        });
        const health = await adapter.health();
        scenarios.push({ name: "health", passed: health.ok, health });
        const passed = scenarios.filter((item) => item.passed).length, failed = scenarios.length - passed;
        await context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageIntegrations");
          await tx.adapterCertificationRun.update({ where: { id: run.id }, data: { scenarios, passed, failed, status: failed ? "FAILED" : "PASSED", completedAt: /* @__PURE__ */ new Date(), artifactReference: `house:${inputHash}` } });
          await appendAudit(tx, tenantId, context.session.itemId, "adapter.certification_completed", "AdapterCertificationRun", run.id, failed ? "FAILED" : "PASSED", { inputHash, passed, failed, scenarios });
        });
        return run.id;
      },
      setProviderOperationalState: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageIntegrations");
        if (!allowedProviderStates.has(a.status)) throw new Error("INVALID_PROVIDER_STATUS");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageIntegrations");
          const connection = await tx.providerConnection.findFirst({ where: { id: a.connectionId, tenantId } });
          if (!connection) throw new Error("Not found");
          await tx.providerConnection.update({ where: { id: connection.id }, data: { status: a.status } });
          const kind = String(connection.capabilities?.kind ?? "");
          let suspended = 0, failoverId = null;
          if (a.status !== "ACTIVE" && ["sports", "results"].includes(kind)) {
            const failover = await tx.providerConnection.findFirst({ where: { tenantId, id: { not: connection.id }, status: "ACTIVE", certificationStatus: { in: ["INTERNAL", "CERTIFIED"] }, capabilities: { path: ["kind"], equals: kind } }, orderBy: { failoverPriority: "asc" } });
            failoverId = failover?.id ?? null;
            if (!failover) {
              const update = await tx.market.updateMany({ where: { tenantId, status: "OPEN" }, data: { status: "SUSPENDED", version: { increment: 1 } } });
              suspended = update.count;
            }
          }
          await appendAudit(tx, tenantId, context.session.itemId, "provider.status_changed", "ProviderConnection", connection.id, a.reason, { from: connection.status, to: a.status, kind, failoverId, suspended, source: "OPERATOR_ATTESTATION" });
          return true;
        });
      },
      settleCombinationWager: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageRisk");
        return serializable2(context.prisma, async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageRisk");
          await requireTenant({ ...context, prisma: tx }, "canManageRisk");
          const wager = await tx.wager.findFirst({ where: { id: a.wagerId, tenantId } });
          if (wager?.structure === "STRAIGHT" && wager.status !== "PARTIALLY_CASHED_OUT" && !wager.bonusAwardId && !wager.promotionId) return settleFullStraight(tx, tenantId, context.session.itemId, a, context.session);
          return combinationSettlement(tx, tenantId, context.session.itemId, a.wagerId, a.idempotencyKey);
        });
      },
      requestCombinationResettlement: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageRisk");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageRisk");
          const settlement = await tx.settlement.findFirst({ where: { id: a.settlementId, tenantId } });
          if (!settlement?.wagerId) throw new Error("Not found");
          const reviewedLines = await tx.settlementLine.findMany({ where: { tenantId, settlementId: settlement.id } });
          if (reviewedLines.some((line) => line.trace?.contract === "openfront.full-straight.initial.v1")) throw new Error("REVIEWED_STRAIGHT_CORRECTION_PLAN_REQUIRED");
          await lockWagerForSettlement(tx, tenantId, settlement.wagerId);
          await assertCurrentSettlement(tx, tenantId, settlement.wagerId, settlement.id);
          const payloadHash = evidenceHash({ action: "FULL_RESETTLEMENT", settlementId: settlement.id, wagerId: settlement.wagerId });
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `FULL_RESETTLEMENT:${settlement.id}`, payloadHash, ...approvalReview({ action: "FULL_RESETTLEMENT", settlementId: settlement.id, wagerId: settlement.wagerId, version: settlement.version, outcome: settlement.outcome, payoutMinor: settlement.payoutMinor }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          return approval.id;
        });
      },
      resettleCombinationWager: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageRisk");
        return serializable2(context.prisma, async (tx) => {
          const old = await tx.settlement.findFirst({ where: { id: a.settlementId, tenantId }, include: { journalTransaction: { include: { from_JournalEntry_transaction: true } }, from_SettlementLine_settlement: true } });
          if (!old) throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "FULL_RESETTLEMENT", settlementId: old.id, wagerId: old.wagerId });
          await approved(tx, context, "canManageRisk", tenantId, a.approvalId, `FULL_RESETTLEMENT:${old.id}`, payloadHash, a.idempotencyKey);
          return combinationSettlement(tx, tenantId, context.session.itemId, old.wagerId, a.idempotencyKey, old);
        });
      },
      requestCashOutCorrection: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageRisk");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageRisk");
          const candidate = await tx.cashOutAcceptance.findFirst({ where: { id: a.acceptanceId, tenantId, status: "ACCEPTED" }, select: { wagerId: true } });
          if (!candidate?.wagerId) throw new Error("Not found");
          await lockWagerForSettlement(tx, tenantId, candidate.wagerId);
          const acceptance = await tx.cashOutAcceptance.findFirst({ where: { id: a.acceptanceId, tenantId, status: "ACCEPTED" } });
          if (!acceptance) throw new Error("Not found");
          if (await tx.settlement.findFirst({ where: { tenantId, wagerId: acceptance.wagerId } })) throw new Error("CASHOUT_CORRECTION_REQUIRES_SETTLEMENT_CORRECTION");
          const [rows, wager] = await Promise.all([tx.cashOutAcceptance.findMany({ where: { tenantId, wagerId: acceptance.wagerId } }), tx.wager.findFirst({ where: { id: acceptance.wagerId, tenantId }, select: { stakeMinor: true } })]);
          if (!wager) throw new Error("Not found");
          const state = projectCashOutState(wager.stakeMinor, rows);
          if (!state.accepted.some((item) => item.id === acceptance.id)) throw new Error("CASHOUT_ALREADY_CORRECTED");
          const payloadHash = evidenceHash({ action: "CASHOUT_CORRECTION", acceptanceId: acceptance.id, evidenceHash: acceptance.evidenceHash });
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `CASHOUT_CORRECTION:${acceptance.id}`, payloadHash, ...approvalReview({ action: "CASHOUT_CORRECTION", acceptanceId: acceptance.id, evidenceHash: acceptance.evidenceHash, wagerId: acceptance.wagerId, amountMinor: acceptance.amountMinor, currency: acceptance.currency }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          return approval.id;
        });
      },
      correctCashOut: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageRisk");
        return serializable2(context.prisma, async (tx) => {
          const candidate = await tx.cashOutAcceptance.findFirst({ where: { id: a.acceptanceId, tenantId, status: "ACCEPTED" }, select: { wagerId: true } });
          if (!candidate?.wagerId) throw new Error("Not found");
          await lockWagerForSettlement(tx, tenantId, candidate.wagerId);
          const acceptance = await tx.cashOutAcceptance.findFirst({ where: { id: a.acceptanceId, tenantId, status: "ACCEPTED" }, include: { journalTransaction: { include: { from_JournalEntry_transaction: true } }, wager: true } });
          if (!acceptance?.journalTransaction || !acceptance.wager) throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "CASHOUT_CORRECTION", acceptanceId: acceptance.id, evidenceHash: acceptance.evidenceHash });
          await approved(tx, context, "canManageRisk", tenantId, a.approvalId, `CASHOUT_CORRECTION:${acceptance.id}`, payloadHash, a.idempotencyKey);
          const prior = await tx.cashOutAcceptance.findFirst({ where: { tenantId, idempotencyKey: a.idempotencyKey } });
          if (prior) {
            const expectedEvidence = evidenceHash({ reversalOf: acceptance.id, approvalId: a.approvalId, journalId: prior.journalTransactionId });
            if (prior.status === "REVERSED" && prior.reversalOfId === acceptance.id && prior.evidenceHash === expectedEvidence) return prior.id;
            throw new Error("CASHOUT_CORRECTION_IDEMPOTENCY_CONFLICT");
          }
          if (await tx.settlement.findFirst({ where: { tenantId, wagerId: acceptance.wagerId } })) throw new Error("CASHOUT_CORRECTION_REQUIRES_SETTLEMENT_CORRECTION");
          const currentRows = await tx.cashOutAcceptance.findMany({ where: { tenantId, wagerId: acceptance.wagerId } }), currentState = projectCashOutState(acceptance.wager.stakeMinor, currentRows);
          if (!currentState.accepted.some((item) => item.id === acceptance.id)) throw new Error("CASHOUT_ALREADY_CORRECTED");
          const original = { idempotencyKey: acceptance.journalTransaction.idempotencyKey, type: acceptance.journalTransaction.type, entries: acceptance.journalTransaction.from_JournalEntry_transaction.map((entry) => ({ accountId: entry.accountId, currency: entry.currency, side: entry.side, amount: BigInt(entry.amountMinor) })) };
          const reversal = await postJournal(tx, tenantId, reverseJournal(original, `cashout-correction:${a.idempotencyKey}`), acceptance.wagerId);
          const cash = await tx.ledgerAccount.findFirst({ where: { tenantId, playerId: acceptance.playerId, key: "PLAYER_CASH", currency: acceptance.currency } }), balance = cash ? await tx.balanceProjection.findFirst({ where: { tenantId, accountId: cash.id }, orderBy: { version: "desc" } }) : null;
          if (!cash || !balance || BigInt(balance.postedMinor) < BigInt(acceptance.amountMinor)) throw new Error("CASHOUT_CORRECTION_REQUIRES_RECEIVABLE_REVIEW");
          const next = BigInt(balance.postedMinor) - BigInt(acceptance.amountMinor);
          await tx.balanceProjection.create({ data: { tenantId, accountId: cash.id, postedMinor: String(next), pendingMinor: balance.pendingMinor, availableMinor: String(BigInt(balance.availableMinor) + (next - BigInt(balance.postedMinor))), version: Number(balance.version) + 1, asOf: /* @__PURE__ */ new Date() } });
          const corrected = await tx.cashOutAcceptance.create({ data: { tenantId, offerId: acceptance.offerId, wagerId: acceptance.wagerId, playerId: acceptance.playerId, amountMinor: acceptance.amountMinor, currency: acceptance.currency, portionNumerator: acceptance.portionNumerator, portionDenominator: acceptance.portionDenominator, wagerVersion: Number(acceptance.wager.version ?? 1) + 1, acceptedAt: /* @__PURE__ */ new Date(), journalTransactionId: reversal.id, status: "REVERSED", reversalOfId: acceptance.id, idempotencyKey: a.idempotencyKey, evidenceHash: evidenceHash({ reversalOf: acceptance.id, approvalId: a.approvalId, journalId: reversal.id }) } });
          const effectiveRows = await tx.cashOutAcceptance.findMany({ where: { tenantId, wagerId: acceptance.wagerId } }), effectivePortion = projectCashOutState(acceptance.wager.stakeMinor, effectiveRows).closedMillionths, wagerStatus = effectivePortion >= 1000000n ? "CASHED_OUT" : effectivePortion > 0n ? "PARTIALLY_CASHED_OUT" : "OPEN";
          await tx.wager.update({ where: { id: acceptance.wagerId }, data: { status: wagerStatus, version: { increment: 1 } } });
          if (wagerStatus !== "CASHED_OUT") await tx.wagerPart.updateMany({ where: { tenantId, wagerId: acceptance.wagerId, status: "CASHED_OUT" }, data: { status: "OPEN" } });
          const allocations = await tx.wagerExposureAllocation.findMany({ where: { tenantId, wagerId: acceptance.wagerId } }), remainingStakes = remainingStakeByPart(allocations, effectivePortion), remainingLiabilities = remainingStakeByPart(allocations.map((item) => ({ stakeMinor: item.liabilityMinor })), effectivePortion);
          for (const [index, allocation] of allocations.entries()) {
            const remainingStake = remainingStakes[index], remainingLiability = remainingLiabilities[index];
            await tx.wagerExposureAllocation.update({ where: { id: allocation.id }, data: { remainingStakeMinor: String(remainingStake), remainingLiabilityMinor: String(remainingLiability), status: remainingStake === 0n ? "CLOSED" : remainingStake === BigInt(allocation.stakeMinor) ? "OPEN" : "PARTIALLY_CLOSED", version: { increment: 1 } } });
          }
          for (const marketId of new Set(allocations.map((item) => item.marketId))) {
            const active = await tx.wagerExposureAllocation.findMany({ where: { tenantId, marketId, status: { not: "CLOSED" } } }), stake = active.reduce((sum, item) => sum + BigInt(item.remainingStakeMinor), 0n), liability = active.reduce((sum, item) => sum + BigInt(item.remainingLiabilityMinor), 0n), projection = await tx.exposurePosition.findFirst({ where: { tenantId, scopeType: "MARKET", scopeId: marketId, currency: acceptance.currency } });
            if (projection) await tx.exposurePosition.update({ where: { id: projection.id }, data: { stakeMinor: String(stake), liabilityMinor: String(liability), version: { increment: 1 }, asOf: /* @__PURE__ */ new Date() } });
          }
          await appendAudit(tx, tenantId, context.session.itemId, "cashout.corrected", "CashOutAcceptance", corrected.id, "DUAL_APPROVED", { approvalId: a.approvalId, reversalOf: acceptance.id });
          return corrected.id;
        });
      },
      recordComplianceScreening: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageAml");
        if (!["SANCTIONS", "PEP", "ADVERSE_MEDIA", "SOURCE_OF_FUNDS"].includes(a.screeningType) || !["POTENTIAL", "REVIEW", "CONFIRMED", "CLEARED", "FALSE_POSITIVE"].includes(a.status)) throw new Error("INVALID_SCREENING");
        const provider = await context.prisma.providerConnection.findFirst({ where: { tenantId, adapterId: "house-aml", status: "ACTIVE" } });
        if (!provider) throw new Error("AML_PROVIDER_UNAVAILABLE");
        const result = { externalRef: `screening:${a.playerId}:${(0, import_node_crypto14.randomBytes)(12).toString("hex")}` };
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageAml");
          const player = await tx.player.findFirst({ where: { id: a.playerId, tenantId } });
          if (!player) throw new Error("Not found");
          let aml = await tx.aMLCase.findFirst({ where: { tenantId, playerId: player.id, status: { not: "CLOSED" } }, orderBy: { createdAt: "desc" } });
          if (!aml) aml = await tx.aMLCase.create({ data: { tenantId, playerId: player.id, status: "OPEN", riskBand: a.status === "CONFIRMED" ? "HIGH" : "MEDIUM", restrictedEvidence: { provider: provider.id }, ownerId: context.session.itemId } });
          const resolved = ["CONFIRMED", "CLEARED", "FALSE_POSITIVE"].includes(a.status), hit = await tx.screeningHit.create({ data: { tenantId, amlCaseId: aml.id, providerConnectionId: provider.id, screeningType: a.screeningType, matchToken: evidenceHash({ playerId: player.id, externalReference: result.externalRef, screeningType: a.screeningType }), status: a.status, dispositionReason: a.reason, evidenceReference: a.evidenceReference, screenedAt: /* @__PURE__ */ new Date(), resolvedAt: resolved ? /* @__PURE__ */ new Date() : null, ownerId: context.session.itemId } });
          if (a.status === "CONFIRMED") {
            for (const capability of ["WAGER", "DEPOSIT", "MARKETING"]) if (!await tx.accountRestriction.findFirst({ where: { tenantId, playerId: player.id, capability, status: "ACTIVE" } })) await tx.accountRestriction.create({ data: { tenantId, playerId: player.id, capability, reasonCode: `${a.screeningType}_CONFIRMED`, startsAt: /* @__PURE__ */ new Date(), status: "ACTIVE" } });
          }
          await appendAudit(tx, tenantId, context.session.itemId, "compliance.screening_recorded", "ScreeningHit", hit.id, a.status, { playerId: player.id, screeningType: a.screeningType, evidenceReference: a.evidenceReference, providerExternalReference: result.externalRef });
          return hit.id;
        });
      },
      requestDisputeResolution: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageCompliance");
        if (!/^-?[0-9]+$/.test(a.adjustmentMinor)) throw new Error("INVALID_ADJUSTMENT");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
          const dispute = await tx.dispute.findFirst({ where: { id: a.disputeId, tenantId, status: { in: ["OPEN", "TRIAGED", "INVESTIGATING", "APPEALED"] } } });
          if (!dispute) throw new Error("Not found");
          const currency = await disputeCurrency(tx, tenantId, dispute, a.adjustmentMinor);
          const payloadHash = evidenceHash({ action: "DISPUTE_RESOLUTION", disputeId: dispute.id, resolution: a.resolution, adjustmentMinor: a.adjustmentMinor, currency, wagerId: dispute.wagerId ?? null });
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `DISPUTE_RESOLUTION:${dispute.id}`, payloadHash, ...approvalReview({ action: "DISPUTE_RESOLUTION", disputeId: dispute.id, playerId: dispute.playerId, wagerId: dispute.wagerId, category: dispute.category, resolution: a.resolution, adjustmentMinor: a.adjustmentMinor, currency }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          await tx.dispute.update({ where: { id: dispute.id }, data: { status: "PROPOSED_RESOLUTION", resolution: a.resolution, approvalRequestId: approval.id } });
          return approval.id;
        });
      },
      // Privacy request servicing: OPEN -> VERIFYING (identity review) -> IN_PROGRESS -> COMPLETED, or DENIED from any open state.
      // An active legal hold on the player or tenant blocks completing erasure/correction/restriction. NEEDS OWNER: lawful
      // grounds, retention exceptions and response deadlines are merchant policy; this only enforces the declared lifecycle.
      transitionPrivacyRequest: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageCompliance"), next = String(a.status), reason = String(a.reason ?? "").trim(), artifact = String(a.artifactReference ?? "").trim(), allowed = { OPEN: ["VERIFYING", "DENIED"], VERIFYING: ["IN_PROGRESS", "DENIED"], IN_PROGRESS: ["COMPLETED", "DENIED"] };
        if (!reason) throw new Error("PRIVACY_DECISION_REASON_REQUIRED");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
          const request = await tx.customerPrivacyRequest.findFirst({ where: { id: a.requestId, tenantId } });
          if (!request?.playerId) throw new Error("Not found");
          if (!(allowed[request.status] ?? []).includes(next)) throw new Error("INVALID_PRIVACY_TRANSITION");
          const now = /* @__PURE__ */ new Date();
          if (next === "COMPLETED") {
            if (["DELETE", "CORRECT", "RESTRICT"].includes(request.type) && await tx.legalHold.findFirst({ where: { tenantId, status: "ACTIVE", startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }], AND: [{ OR: [{ scopeType: "PLAYER", scopeId: request.playerId }, { scopeType: "TENANT", scopeId: tenantId }] }] } })) throw new Error("LEGAL_HOLD_ACTIVE");
          }
          const terminal = next === "COMPLETED" || next === "DENIED";
          const delivered = next === "COMPLETED" && ["ACCESS", "EXPORT", "PORTABILITY"].includes(request.type) ? artifact || "customer-download:on-demand-v1" : artifact;
          const updated = await tx.customerPrivacyRequest.updateMany({ where: { id: request.id, tenantId, status: request.status }, data: { status: next, ...terminal ? { completedAt: now, decisionReason: reason } : {}, ...delivered ? { artifactReference: delivered } : {} } });
          if (updated.count !== 1) throw new Error("STALE_PRIVACY_REQUEST");
          await appendAudit(tx, tenantId, context.session.itemId, "privacy.request_transitioned", "CustomerPrivacyRequest", request.id, reason, { from: request.status, to: next, type: request.type, playerId: request.playerId, artifactReference: delivered || null });
          return true;
        });
      },
      // A rejected, expired or still-pending proposal returns the dispute to INVESTIGATING so a revised proposal can be
      // requested with fresh independent approval. The old request keeps its decision and can never authorize the revision.
      withdrawDisputeProposal: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageCompliance");
        return serializable2(context.prisma, async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
          await tx.$queryRaw`SELECT id FROM "Dispute" WHERE id = ${a.disputeId} AND tenant = ${tenantId} FOR UPDATE`;
          const dispute = await tx.dispute.findFirst({ where: { id: a.disputeId, tenantId, status: "PROPOSED_RESOLUTION" } });
          if (!dispute) throw new Error("Not found");
          const proposal = dispute.approvalRequestId ? await tx.approvalRequest.findFirst({ where: { id: dispute.approvalRequestId, tenantId } }) : null, now = /* @__PURE__ */ new Date();
          if (proposal?.status === "PENDING") {
            const expired = await tx.approvalRequest.updateMany({ where: { id: proposal.id, tenantId, status: "PENDING" }, data: { status: "EXPIRED" } });
            if (expired.count !== 1) throw new Error("APPROVAL_ALREADY_DECIDED");
          } else if (proposal?.status === "APPROVED" && !proposal.consumedAt && proposal.expiresAt && new Date(proposal.expiresAt) > now) throw new Error("APPROVED_PROPOSAL_STILL_APPLICABLE");
          const moved = await tx.dispute.updateMany({ where: { id: dispute.id, tenantId, status: "PROPOSED_RESOLUTION", approvalRequestId: dispute.approvalRequestId }, data: { status: "INVESTIGATING" } });
          if (moved.count !== 1) throw new Error("STALE_DISPUTE_STATE");
          const event = await tx.disputeEvent.create({ data: { tenantId, disputeId: dispute.id, type: "PROPOSAL_WITHDRAWN", actorId: context.session.itemId, evidenceHash: proposal?.payloadHash ?? evidenceHash({ disputeId: dispute.id, resolution: dispute.resolution }), details: { approvalId: proposal?.id ?? null, approvalStatus: proposal?.status ?? null, previousResolution: dispute.resolution, reason: a.reason } } });
          await appendAudit(tx, tenantId, context.session.itemId, "dispute.proposal_withdrawn", "Dispute", dispute.id, a.reason, { approvalId: proposal?.id ?? null, approvalStatus: proposal?.status ?? null });
          return event.id;
        });
      },
      applyDisputeResolution: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageCompliance");
        return serializable2(context.prisma, async (tx) => {
          const dispute = await tx.dispute.findFirst({ where: { id: a.disputeId, tenantId, status: "PROPOSED_RESOLUTION" } });
          if (!dispute?.playerId) throw new Error("Not found");
          if (!/^-?[0-9]+$/.test(String(a.adjustmentMinor ?? ""))) throw new Error("INVALID_ADJUSTMENT");
          const currency = await disputeCurrency(tx, tenantId, dispute, a.adjustmentMinor);
          const payloadHash = evidenceHash({ action: "DISPUTE_RESOLUTION", disputeId: dispute.id, resolution: a.resolution, adjustmentMinor: a.adjustmentMinor, currency, wagerId: dispute.wagerId ?? null });
          await approved(tx, context, "canManageCompliance", tenantId, a.approvalId, `DISPUTE_RESOLUTION:${dispute.id}`, payloadHash);
          const adjustment = BigInt(a.adjustmentMinor);
          if (adjustment !== 0n) {
            if (!currency) throw new Error("DISPUTE_CURRENCY_REQUIRES_REVIEW");
            const accounts = await accountMap(tx, tenantId, dispute.playerId, currency), amount = adjustment < 0n ? -adjustment : adjustment, journal = await postJournal(tx, tenantId, { idempotencyKey: `dispute:${dispute.id}:${a.approvalId}`, type: "DISPUTE_ADJUSTMENT", entries: adjustment > 0n ? [{ accountId: accounts.WINNINGS_EXPENSE.id, currency, side: "DEBIT", amount }, { accountId: accounts.PLAYER_CASH.id, currency, side: "CREDIT", amount }] : [{ accountId: accounts.PLAYER_CASH.id, currency, side: "DEBIT", amount }, { accountId: accounts.GAMING_REVENUE.id, currency, side: "CREDIT", amount }] }, dispute.id);
            if (journal.replayed) throw new Error("JOURNAL_ALREADY_POSTED");
            const balance = await tx.balanceProjection.findFirst({ where: { tenantId, accountId: accounts.PLAYER_CASH.id }, orderBy: { version: "desc" } }), next = BigInt(balance?.postedMinor ?? "0") + adjustment;
            if (!balance || next < 0n || BigInt(balance.availableMinor) + adjustment < 0n) throw new Error("ADJUSTMENT_REQUIRES_RECEIVABLE_REVIEW");
            await tx.balanceProjection.create({ data: { tenantId, accountId: accounts.PLAYER_CASH.id, postedMinor: String(next), pendingMinor: balance.pendingMinor, availableMinor: String(BigInt(balance.availableMinor) + (next - BigInt(balance.postedMinor))), version: Number(balance.version) + 1, asOf: /* @__PURE__ */ new Date() } });
            await tx.disputeEvent.create({ data: { tenantId, disputeId: dispute.id, type: "MONETARY_ADJUSTMENT", actorId: context.session.itemId, evidenceHash: payloadHash, details: { journalId: journal.id, adjustmentMinor: a.adjustmentMinor, currency } } });
          }
          await tx.dispute.update({ where: { id: dispute.id }, data: { status: "RESOLVED", resolution: a.resolution, resolvedAt: /* @__PURE__ */ new Date() } });
          await tx.disputeEvent.create({ data: { tenantId, disputeId: dispute.id, type: "RESOLVED", actorId: context.session.itemId, evidenceHash: payloadHash, details: { resolution: a.resolution, approvalId: a.approvalId } } });
          await appendAudit(tx, tenantId, context.session.itemId, "dispute.resolved", "Dispute", dispute.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash, adjustmentMinor: a.adjustmentMinor });
          return true;
        });
      },
      setSupportCaseStatus: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageCompliance");
        if (!["TRIAGED", "WAITING_CUSTOMER", "WAITING_OPERATOR", "RESOLVED", "CLOSED"].includes(a.status)) throw new Error("INVALID_CASE_STATUS");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
          const item = await tx.supportCase.findFirst({ where: { id: a.caseId, tenantId } });
          if (!item) throw new Error("Not found");
          assertSupportCaseTransition(item.status, a.status);
          const caseMoved = await tx.supportCase.updateMany({ where: { id: item.id, tenantId, status: item.status }, data: { status: a.status, ownerId: context.session.itemId, resolvedAt: ["RESOLVED", "CLOSED"].includes(a.status) ? /* @__PURE__ */ new Date() : null } });
          if (caseMoved.count !== 1) throw new Error("STALE_SUPPORT_CASE");
          await tx.supportCaseEvent.create({ data: { tenantId, supportCaseId: item.id, type: a.status === "RESOLVED" ? "RESOLVED" : "OPERATOR_MESSAGE", actorType: "STAFF", actorId: context.session.itemId, body: a.customerMessage, evidenceHash: evidenceHash({ caseId: item.id, status: a.status, message: a.customerMessage, reason: a.reason }), visibility: "CUSTOMER" } });
          await appendAudit(tx, tenantId, context.session.itemId, "support.status_changed", "SupportCase", item.id, a.reason, { from: item.status, to: a.status });
          return true;
        });
      },
      runSafeguardingReconciliation: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageFinance"), asset = nonnegativeMoney(a.assetMinor, "INVALID_ASSET_AMOUNT"), asOf = await operatorInstant(context, tenantId, a.asOf, "AS_OF");
        if (asOf.getTime() > Date.now() + 6e4) throw new Error("AS_OF_IN_FUTURE");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageFinance");
          const account = await tx.safeguardingAccount.findFirst({ where: { id: a.accountId, tenantId, status: "ACTIVE" } });
          if (!account) throw new Error("Not found");
          const ledger = await playerLiabilityAsOf(tx, tenantId, account.currency, asOf);
          const liability = ledger.total, difference = asset - liability, row = await tx.safeguardingReconciliation.create({ data: { tenantId, safeguardingAccountId: account.id, asOf, safeguardedAssetMinor: String(asset), playerLiabilityMinor: String(liability), differenceMinor: String(difference), status: difference === 0n ? "MATCHED" : difference < 0n ? "SHORTFALL" : "SURPLUS", evidenceHash: evidenceHash({ accountId: account.id, accountReference: account.accountReference, currency: account.currency, asOf, asset: String(asset), assetSource: "OPERATOR_ATTESTED", liability: String(liability), liabilityBasis: "PLAYER_LIABILITY_LEDGER_AS_OF", journalEntryCount: ledger.count, difference: String(difference) }) } });
          await appendAudit(tx, tenantId, context.session.itemId, "safeguarding.reconciled", "SafeguardingReconciliation", row.id, "FINANCE_CONTROL", { differenceMinor: String(difference), assetSource: "OPERATOR_ATTESTED", liabilityBasis: "PLAYER_LIABILITY_LEDGER_AS_OF", journalEntryCount: ledger.count, asOf });
          return row.id;
        });
      },
      openChargeback: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageFinance"), amount = money2(a.amountMinor);
        return serializable2(context.prisma, async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageFinance");
          const prior = await tx.paymentIntent.findFirst({ where: { tenantId, idempotencyKey: a.idempotencyKey } });
          if (prior) {
            if (prior.type !== "CHARGEBACK" || prior.riskEvidence?.originalPaymentIntentId !== a.paymentIntentId || prior.amountMinor !== String(amount)) throw new Error("IDEMPOTENCY_KEY_CONFLICT");
            return prior.id;
          }
          await tx.$queryRaw`SELECT id FROM "PaymentIntent" WHERE id = ${String(a.paymentIntentId ?? "")} AND tenant = ${tenantId} FOR UPDATE`;
          const original = await tx.paymentIntent.findFirst({ where: { id: a.paymentIntentId, tenantId, type: "DEPOSIT", status: "SUCCEEDED" } });
          if (!original?.playerId) throw new Error("INVALID_CHARGEBACK");
          const priorChargebacks = await tx.paymentIntent.findMany({ where: { tenantId, type: "CHARGEBACK", providerSessionReference: `chargeback:${original.id}`, status: { notIn: ["FAILED", "CANCELLED"] } }, select: { amountMinor: true } }), alreadyReversed = priorChargebacks.reduce((sum, item) => sum + BigInt(item.amountMinor), 0n);
          if (alreadyReversed + amount > BigInt(original.amountMinor)) throw new Error("CHARGEBACK_EXCEEDS_REMAINING_AMOUNT");
          const [cash, clearing, loss] = await Promise.all([tx.ledgerAccount.findFirst({ where: { tenantId, playerId: original.playerId, key: "PLAYER_CASH", currency: original.currency } }), tx.ledgerAccount.findFirst({ where: { tenantId, playerId: null, key: "PAYMENT_CLEARING", currency: original.currency } }), tx.ledgerAccount.findFirst({ where: { tenantId, playerId: null, key: "CHARGEBACK_LOSS", currency: original.currency } })]);
          const balance = cash ? await tx.balanceProjection.findFirst({ where: { tenantId, accountId: cash.id }, orderBy: { version: "desc" } }) : null;
          if (!cash || !clearing || !loss || !balance) throw new Error("CHARGEBACK_LEDGER_UNAVAILABLE");
          const recoverable = BigInt(balance.availableMinor) < amount ? BigInt(balance.availableMinor) : amount, shortage = amount - recoverable;
          const intent = await tx.paymentIntent.create({ data: { tenantId, playerId: original.playerId, providerConnectionId: original.providerConnectionId, type: "CHARGEBACK", amountMinor: String(amount), feeMinor: "0", currency: original.currency, idempotencyKey: a.idempotencyKey, paymentMethodReference: original.paymentMethodReference, providerSessionReference: `chargeback:${original.id}`, riskEvidence: { originalPaymentIntentId: original.id, reason: a.reason, shortageMinor: String(shortage), priorReversedMinor: String(alreadyReversed), evidenceType: "OPERATOR_ATTESTED", externalConfirmation: null }, status: "REVIEW", completedAt: null } });
          const entries = [];
          if (recoverable > 0n) entries.push({ accountId: cash.id, currency: original.currency, side: "DEBIT", amount: recoverable });
          if (shortage > 0n) entries.push({ accountId: loss.id, currency: original.currency, side: "DEBIT", amount: shortage });
          entries.push({ accountId: clearing.id, currency: original.currency, side: "CREDIT", amount });
          const journal = await postJournal(tx, tenantId, { idempotencyKey: `chargeback:${a.idempotencyKey}`, type: "CHARGEBACK", entries }, intent.id), next = BigInt(balance.postedMinor) - recoverable;
          if (journal.replayed) throw new Error("JOURNAL_ALREADY_POSTED");
          await tx.balanceProjection.create({ data: { tenantId, accountId: cash.id, postedMinor: String(next), pendingMinor: balance.pendingMinor, availableMinor: String(BigInt(balance.availableMinor) + (next - BigInt(balance.postedMinor))), version: Number(balance.version) + 1, asOf: /* @__PURE__ */ new Date() } });
          if (shortage > 0n) await tx.accountRestriction.create({ data: { tenantId, playerId: original.playerId, capability: "WAGER", reasonCode: "CHARGEBACK_SHORTFALL", startsAt: /* @__PURE__ */ new Date(), status: "ACTIVE" } });
          await appendAudit(tx, tenantId, context.session.itemId, "payment.chargeback_opened", "PaymentIntent", intent.id, a.reason, { originalPaymentIntentId: original.id, amountMinor: String(amount), shortageMinor: String(shortage), journalId: journal.id });
          return intent.id;
        });
      },
      requestTaxRule: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageFinance");
        if (!/^\d+$/.test(a.rateNumerator) || !/^\d+$/.test(a.rateDenominator) || BigInt(a.rateDenominator) <= 0n) throw new Error("INVALID_TAX_RATE");
        assertSupportedTaxRule(a.basis, a.roundingRule);
        const effectiveFrom = await operatorInstant(context, tenantId, a.effectiveFrom, "EFFECTIVE_FROM"), payloadHash = evidenceHash({ action: "TAX_RULE", jurisdictionId: a.jurisdictionId, key: a.key, basis: a.basis, rateNumerator: a.rateNumerator, rateDenominator: a.rateDenominator, roundingRule: a.roundingRule, effectiveFrom });
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageFinance");
          const jurisdiction = await tx.jurisdiction.findUnique({ where: { id: a.jurisdictionId } });
          if (!jurisdiction) throw new Error("Not found");
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `TAX_RULE:${a.jurisdictionId}:${a.key}`, payloadHash, ...approvalReview({ action: "TAX_RULE", jurisdictionId: a.jurisdictionId, key: a.key, basis: a.basis, rateNumerator: a.rateNumerator, rateDenominator: a.rateDenominator, roundingRule: a.roundingRule, effectiveFrom }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          return approval.id;
        });
      },
      applyTaxRule: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageFinance"), effectiveFrom = await operatorInstant(context, tenantId, a.effectiveFrom, "EFFECTIVE_FROM"), payloadHash = evidenceHash({ action: "TAX_RULE", jurisdictionId: a.jurisdictionId, key: a.key, basis: a.basis, rateNumerator: a.rateNumerator, rateDenominator: a.rateDenominator, roundingRule: a.roundingRule, effectiveFrom });
        return context.prisma.$transaction(async (tx) => {
          await approved(tx, context, "canManageFinance", tenantId, a.approvalId, `TAX_RULE:${a.jurisdictionId}:${a.key}`, payloadHash);
          const version = await tx.taxRuleVersion.count({ where: { tenantId, jurisdictionId: a.jurisdictionId, key: a.key } }) + 1, row = await tx.taxRuleVersion.create({ data: { tenantId, jurisdictionId: a.jurisdictionId, key: a.key, version, basis: a.basis, rateNumerator: a.rateNumerator, rateDenominator: a.rateDenominator, roundingRule: a.roundingRule, effectiveFrom, status: "ACTIVE", evidenceHash: payloadHash } });
          await appendAudit(tx, tenantId, context.session.itemId, "tax.rule_activated", "TaxRuleVersion", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash });
          return row.id;
        });
      },
      assessSettlementTax: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageFinance");
        return serializable2(context.prisma, async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageFinance");
          const settlement = await tx.settlement.findFirst({ where: { id: a.settlementId, tenantId }, include: { wager: true } }), rule = await tx.taxRuleVersion.findFirst({ where: { id: a.taxRuleId, tenantId, status: "ACTIVE" } });
          if (!settlement?.wager || !rule) throw new Error("Not found");
          assertSupportedTaxRule(String(rule.basis), rule.roundingRule);
          if (settlement.reversalOfId || await tx.settlement.findFirst({ where: { tenantId, reversalOfId: settlement.id } })) throw new Error("TAX_SETTLEMENT_NOT_CURRENT");
          const ruleIdentity = `${rule.key}:v${rule.version}:${rule.id}`;
          await tx.$queryRaw`SELECT id FROM "Wager" WHERE id = ${settlement.wagerId} FOR UPDATE`;
          const existing = await tx.taxAssessment.findFirst({ where: { tenantId, wagerId: settlement.wagerId, ruleVersion: ruleIdentity, status: { not: "REVERSED" } } });
          if (existing) return existing.id;
          const settledAt = settlement.createdAt;
          if (rule.effectiveFrom > settledAt || rule.effectiveTo && rule.effectiveTo <= settledAt) throw new Error("TAX_RULE_NOT_EFFECTIVE");
          const operatorJurisdiction = settlement.wager.operatorJurisdictionId ? await tx.operatorJurisdiction.findFirst({ where: { id: settlement.wager.operatorJurisdictionId, tenantId } }) : null;
          if (!operatorJurisdiction?.jurisdictionId || operatorJurisdiction.jurisdictionId !== rule.jurisdictionId) throw new Error("TAX_RULE_JURISDICTION_MISMATCH");
          const stake = BigInt(settlement.wager.stakeMinor), payout = BigInt(settlement.payoutMinor), basis = rule.basis === "STAKE" ? stake : rule.basis === "WINNINGS" ? payout : stake - payout, nonnegative = basis < 0n ? 0n : basis, amount = roundTax(nonnegative * BigInt(rule.rateNumerator), BigInt(rule.rateDenominator), rule.roundingRule);
          let journalId = null;
          if (amount > 0n) {
            const [expense, payable] = await Promise.all([tx.ledgerAccount.findFirst({ where: { tenantId, key: "TAX_EXPENSE", currency: settlement.wager.currency } }), tx.ledgerAccount.findFirst({ where: { tenantId, key: "TAX_PAYABLE", currency: settlement.wager.currency } })]);
            if (!expense || !payable) throw new Error("TAX_LEDGER_UNAVAILABLE");
            journalId = (await postJournal(tx, tenantId, { idempotencyKey: `tax:${settlement.id}:${rule.id}`, type: "TAX_ASSESSMENT", entries: [{ accountId: expense.id, currency: settlement.wager.currency, side: "DEBIT", amount }, { accountId: payable.id, currency: settlement.wager.currency, side: "CREDIT", amount }] }, settlement.id)).id;
          }
          const assessment = await tx.taxAssessment.create({ data: { tenantId, wagerId: settlement.wagerId, ruleVersion: ruleIdentity, basisMinor: String(nonnegative), amountMinor: String(amount), currency: settlement.wager.currency, status: amount > 0n ? "POSTED" : "CALCULATED" } });
          await appendAudit(tx, tenantId, context.session.itemId, "tax.assessed", "TaxAssessment", assessment.id, rule.key, { settlementId: settlement.id, taxRuleId: rule.id, ruleIdentity, basis: rule.basis, basisSemantics: rule.basis === "WINNINGS" ? "GROSS_PAYOUT" : rule.basis === "GGR" ? "STAKE_MINUS_PAYOUT" : "STAKE", rateNumerator: rule.rateNumerator, rateDenominator: rule.rateDenominator, roundingRule: rule.roundingRule, jurisdictionId: rule.jurisdictionId, requestKey: a.idempotencyKey, basisMinor: String(nonnegative), amountMinor: String(amount), journalId });
          return assessment.id;
        });
      },
      requestLedgerAdjustment: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageFinance");
        money2(a.amountMinor);
        if (!["DEBIT", "CREDIT"].includes(a.direction)) throw new Error("INVALID_DIRECTION");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageFinance");
          const account = await tx.ledgerAccount.findFirst({ where: { id: a.accountId, tenantId } });
          if (!account) throw new Error("Not found");
          const evidence = object(a.evidence, "INVALID_EVIDENCE");
          if (evidence.reconciliationItemId !== void 0) {
            const item = await tx.reconciliationItem.findFirst({ where: { id: String(evidence.reconciliationItemId), tenantId, status: "OPEN" } }), difference = item ? BigInt(item.differenceMinor || "0") : 0n;
            if (!item) throw new Error("RECONCILIATION_ITEM_NOT_OPEN");
            if (item.currency !== account.currency || (difference < 0n ? -difference : difference) !== BigInt(a.amountMinor)) throw new Error("RECONCILIATION_ITEM_MISMATCH");
          }
          const payloadHash = evidenceHash({ action: "LEDGER_ADJUSTMENT", accountId: account.id, amountMinor: a.amountMinor, direction: a.direction, reasonCode: a.reasonCode, evidence });
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `LEDGER_ADJUSTMENT:${account.id}:${a.amountMinor}:${a.direction}`, payloadHash, ...approvalReview({ action: "LEDGER_ADJUSTMENT", accountId: account.id, accountKey: account.key, playerId: account.playerId, currency: account.currency, amountMinor: a.amountMinor, direction: a.direction, reasonCode: a.reasonCode, evidence }), requesterId: context.session.itemId, status: "PENDING", reason: a.reasonCode } });
          const row = await tx.ledgerAdjustmentRequest.create({ data: { tenantId, playerId: account.playerId, accountId: account.id, amountMinor: a.amountMinor, currency: account.currency, direction: a.direction, reasonCode: a.reasonCode, evidence, status: "PENDING", requesterId: context.session.itemId, approvalRequestId: approval.id } });
          return row.id;
        });
      },
      applyLedgerAdjustment: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageFinance");
        return serializable2(context.prisma, async (tx) => {
          const row = await tx.ledgerAdjustmentRequest.findFirst({ where: { id: a.adjustmentId, tenantId }, include: { account: true } });
          if (!row?.account || row.approvalRequestId !== a.approvalId) throw new Error("Not found");
          if (row.status === "POSTED" && row.journalTransactionId) return row.journalTransactionId;
          if (row.status !== "PENDING") throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "LEDGER_ADJUSTMENT", accountId: row.account.id, amountMinor: row.amountMinor, direction: row.direction, reasonCode: row.reasonCode, evidence: row.evidence });
          await approved(tx, context, "canManageFinance", tenantId, a.approvalId, `LEDGER_ADJUSTMENT:${row.account.id}:${row.amountMinor}:${row.direction}`, payloadHash);
          const offset = await tx.ledgerAccount.findFirst({ where: { tenantId, key: row.direction === "CREDIT" ? "WINNINGS_EXPENSE" : "GAMING_REVENUE", currency: row.currency } });
          if (!offset) throw new Error("MISSING_OFFSET_ACCOUNT");
          const amount = BigInt(row.amountMinor), journal = await postJournal(tx, tenantId, { idempotencyKey: `ledger-adjustment:${row.id}`, type: "LEDGER_ADJUSTMENT", entries: row.direction === "CREDIT" ? [{ accountId: offset.id, currency: row.currency, side: "DEBIT", amount }, { accountId: row.account.id, currency: row.currency, side: "CREDIT", amount }] : [{ accountId: row.account.id, currency: row.currency, side: "DEBIT", amount }, { accountId: offset.id, currency: row.currency, side: "CREDIT", amount }] }, row.id);
          if (journal.replayed) throw new Error("JOURNAL_ALREADY_POSTED");
          if (row.account.playerId) {
            const balance = await tx.balanceProjection.findFirst({ where: { tenantId, accountId: row.account.id }, orderBy: { version: "desc" } }), next = BigInt(balance?.postedMinor ?? "0") + (row.direction === "CREDIT" ? amount : -amount);
            if (!balance || next < 0n || BigInt(balance.availableMinor) + (next - BigInt(balance.postedMinor)) < 0n) throw new Error("ADJUSTMENT_REQUIRES_RECEIVABLE_REVIEW");
            await tx.balanceProjection.create({ data: { tenantId, accountId: row.account.id, postedMinor: String(next), pendingMinor: balance.pendingMinor, availableMinor: String(BigInt(balance.availableMinor) + (next - BigInt(balance.postedMinor))), version: Number(balance.version) + 1, asOf: /* @__PURE__ */ new Date() } });
          }
          await tx.ledgerAdjustmentRequest.update({ where: { id: row.id }, data: { status: "POSTED", journalTransactionId: journal.id } });
          await appendAudit(tx, tenantId, context.session.itemId, "ledger.adjusted", "LedgerAdjustmentRequest", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, journalId: journal.id, payloadHash, requestKey: a.idempotencyKey });
          const linkedItemId = row.evidence?.reconciliationItemId;
          if (linkedItemId !== void 0) {
            const linked = await tx.reconciliationItem.updateMany({ where: { id: String(linkedItemId), tenantId, status: "OPEN", currency: row.currency }, data: { status: "RESOLVED", resolutionJournalId: journal.id } });
            if (linked.count !== 1) throw new Error("RECONCILIATION_ITEM_NOT_OPEN");
          }
          return journal.id;
        });
      },
      runRetentionDryRun: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageCompliance"), from = await operatorInstant(context, tenantId, a.windowFrom, "WINDOW_FROM"), to = await operatorInstant(context, tenantId, a.windowTo, "WINDOW_TO");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
          const policy = await tx.retentionPolicyVersion.findFirst({ where: { id: a.policyId, tenantId, status: "ACTIVE" } });
          if (!policy || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from >= to) throw new Error("INVALID_RETENTION_RUN");
          const asOf = /* @__PURE__ */ new Date(), manifest = await retentionCandidates(tx, tenantId, policy, from, to, asOf, asOf), dryRunHash = manifest.manifestHash;
          const run = await tx.retentionExecution.create({ data: { tenantId, policyVersionId: policy.id, windowFrom: from, windowTo: to, candidateCount: manifest.candidateCount, heldCount: manifest.held.length, archivedCount: 0, deletedCount: 0, status: "DRY_RUN", dryRunHash, createdAt: asOf } });
          await appendAudit(tx, tenantId, context.session.itemId, "retention.dry_run", "RetentionExecution", run.id, "NO_DATA_MUTATION", { dryRunHash, candidateCount: manifest.candidateCount, eligibleCount: manifest.eligible.length, heldCount: manifest.held.length, cutoff: manifest.cutoff.toISOString(), holdIds: manifest.holdIds });
          return run.id;
        });
      },
      requestRetentionExecution: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageCompliance");
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canManageCompliance");
          const run = await tx.retentionExecution.findFirst({ where: { id: a.executionId, tenantId, status: "DRY_RUN" } });
          if (!run) throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "RETENTION_EXECUTION", executionId: run.id, dryRunHash: run.dryRunHash, candidateCount: run.candidateCount, heldCount: run.heldCount });
          const approval = await tx.approvalRequest.create({ data: { tenantId, action: `RETENTION_EXECUTION:${run.id}`, payloadHash, ...approvalReview({ action: "RETENTION_EXECUTION", executionId: run.id, policyVersionId: run.policyVersionId, windowFrom: run.windowFrom, windowTo: run.windowTo, dryRunHash: run.dryRunHash, candidateCount: run.candidateCount, heldCount: run.heldCount }), requesterId: context.session.itemId, status: "PENDING", reason: a.reason } });
          await tx.retentionExecution.update({ where: { id: run.id }, data: { status: "PENDING_APPROVAL", approvalRequestId: approval.id } });
          return approval.id;
        });
      },
      applyRetentionExecution: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canManageCompliance");
        return context.prisma.$transaction(async (tx) => {
          await tx.$executeRaw`LOCK TABLE "LegalHold" IN SHARE MODE`;
          const run = await tx.retentionExecution.findFirst({ where: { id: a.executionId, tenantId, status: "PENDING_APPROVAL" }, include: { policyVersion: true } });
          if (!run?.policyVersion) throw new Error("Not found");
          const payloadHash = evidenceHash({ action: "RETENTION_EXECUTION", executionId: run.id, dryRunHash: run.dryRunHash, candidateCount: run.candidateCount, heldCount: run.heldCount });
          await approved(tx, context, "canManageCompliance", tenantId, a.approvalId, `RETENTION_EXECUTION:${run.id}`, payloadHash);
          await tx.$queryRaw`SELECT id FROM "RetentionPolicyVersion" WHERE id = ${run.policyVersion.id} AND tenant = ${tenantId} FOR SHARE`;
          const policy = await tx.retentionPolicyVersion.findFirst({ where: { id: run.policyVersion.id, tenantId, status: "ACTIVE" } });
          if (!policy) throw new Error("RETENTION_POLICY_NOT_ACTIVE");
          const now = /* @__PURE__ */ new Date(), manifest = await retentionCandidates(tx, tenantId, policy, run.windowFrom, run.windowTo, new Date(run.createdAt), now);
          if (manifest.manifestHash !== run.dryRunHash) throw new Error("RETENTION_MANIFEST_CHANGED_REVIEW_REQUIRED");
          let deletedCount = 0, tokenizedCount = 0;
          if (manifest.eligible.length && policy.recordClass === "CUSTOMER_SESSION") {
            deletedCount = (await tx.customerSession.deleteMany({ where: { tenantId, id: { in: manifest.eligible } } })).count;
          } else if (manifest.eligible.length && policy.recordClass === "GEO") {
            tokenizedCount = (await tx.geoCheck.updateMany({ where: { tenantId, id: { in: manifest.eligible } }, data: { coarseEvidence: { retained: GEO_TOKENIZED_MARKER, policyVersionId: policy.id } } })).count;
          }
          if (deletedCount + tokenizedCount !== manifest.eligible.length) throw new Error("RETENTION_EFFECT_MISMATCH");
          const audit = await appendAudit(tx, tenantId, context.session.itemId, "retention.executed", "RetentionExecution", run.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash, manifestHash: manifest.manifestHash, disposition: `${policy.recordClass}:${policy.deletionMode}`, deletedCount, tokenizedCount, heldCount: manifest.held.length, eligible: manifest.eligible, held: manifest.held });
          const done = await tx.retentionExecution.updateMany({ where: { id: run.id, tenantId, status: "PENDING_APPROVAL" }, data: { status: "COMPLETED", archivedCount: tokenizedCount, deletedCount, heldCount: manifest.held.length, artifactReference: `audit:${audit.id}`, completedAt: now } });
          if (done.count !== 1) throw new Error("RETENTION_EXECUTION_CHANGED");
          return true;
        });
      },
      // Exports are CSV files built from the operator's own records. Sensitivity follows the data set, never the form;
      // restricted sets wait for a second person. The file is rebuilt from the saved window on each download.
      requestDataExport: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canReadAudit"), raw = object(a.scope, "INVALID_EXPORT_SCOPE");
        if (!EXPORT_TYPES.includes(a.type)) throw new Error("INVALID_EXPORT_TYPE");
        const type = a.type, classification = EXPORT_CLASSIFICATION[type], from = await operatorInstant(context, tenantId, raw.from, "WINDOW_FROM"), to = await operatorInstant(context, tenantId, raw.to, "WINDOW_TO");
        if (from >= to) throw new Error("INVALID_REPORT_PERIOD");
        const expiresAt = new Date(Date.now() + 7 * 864e5), scope = { from: from.toISOString(), to: to.toISOString() };
        const requiresApproval = classification.startsWith("RESTRICTED_"), payloadHash = evidenceHash({ type, classification, scope });
        return context.prisma.$transaction(async (tx) => {
          await assertCurrentActor(tx, context, tenantId, "canReadAudit");
          let approval = null, built = null;
          if (requiresApproval) approval = await tx.approvalRequest.create({ data: { tenantId, action: `DATA_EXPORT:${type}:${classification}`, payloadHash, ...approvalReview({ type, classification, scope }), requesterId: context.session.itemId, status: "PENDING", reason: "Restricted data leaves the system as a file" } });
          else built = await buildDataExport(tx, tenantId, type, from, to);
          const row = await tx.dataExport.create({ data: { tenantId, requestedBy: context.session.itemId, type, scope, classification, status: built ? "READY" : "PENDING", rowCount: built?.rowCount ?? 0, contentHash: built?.contentHash ?? "", expiresAt, approvalRequestId: approval?.id } });
          await appendAudit(tx, tenantId, context.session.itemId, "export.requested", "DataExport", row.id, classification, { payloadHash, approvalId: approval?.id ?? null, rowCount: built?.rowCount ?? null, contentHash: built?.contentHash ?? null });
          return row.id;
        }, { timeout: 6e4 });
      },
      applyApprovedDataExport: async (_r, a, context) => {
        const tenantId = await requireTenant(context, "canReadAudit");
        return context.prisma.$transaction(async (tx) => {
          const row = await tx.dataExport.findFirst({ where: { id: a.exportId, tenantId, status: "PENDING" } });
          if (!row) throw new Error("Not found");
          const scope = row.scope;
          const payloadHash = evidenceHash({ type: row.type, classification: row.classification, scope });
          await approved(tx, context, "canReadAudit", tenantId, a.approvalId, `DATA_EXPORT:${row.type}:${row.classification}`, payloadHash);
          const built = await buildDataExport(tx, tenantId, row.type, new Date(scope.from), new Date(scope.to));
          await tx.dataExport.update({ where: { id: row.id }, data: { status: "READY", rowCount: built.rowCount, contentHash: built.contentHash, expiresAt: new Date(Date.now() + 7 * 864e5) } });
          await appendAudit(tx, tenantId, context.session.itemId, "export.approved", "DataExport", row.id, "DUAL_APPROVED", { approvalId: a.approvalId, payloadHash, rowCount: built.rowCount, contentHash: built.contentHash });
          return true;
        }, { timeout: 6e4 });
      }
    } };
  }
});

// features/keystone/mutations/createInitialUser.ts
async function createInitialUser(root, { data }, context) {
  const itemId = await sportsbookFullResolvers.Mutation.bootstrapOperatorAdmin(root, {
    name: data.name ?? "",
    email: data.email ?? "",
    password: data.password ?? ""
  }, context);
  const sessionToken = await context.sessionStrategy?.start({ data: { listKey: "User", itemId }, context });
  if (typeof sessionToken !== "string" || !sessionToken) throw new Error("Failed to start session");
  const item = await context.sudo().db.User.findOne({ where: { id: itemId } });
  return { sessionToken, item };
}
var graphql3, createInitialUserTypeDefs;
var init_createInitialUser = __esm({
  "features/keystone/mutations/createInitialUser.ts"() {
    "use strict";
    init_sportsbook_full();
    graphql3 = String.raw;
    createInitialUserTypeDefs = graphql3`
  input CreateInitialUserInput {
    name: String
    email: String
    password: String
  }

  type Mutation {
    createInitialUser(data: CreateInitialUserInput!): UserAuthenticationWithPasswordSuccess!
  }
`;
  }
});

// features/sportsbook/domain/balance.ts
function nextProjection(current, change, now = /* @__PURE__ */ new Date()) {
  const postedDelta = change.postedDelta ?? 0n;
  const availableDelta = change.availableDelta ?? postedDelta;
  const posted = BigInt(current.postedMinor) + postedDelta;
  const available = BigInt(current.availableMinor) + availableDelta;
  if (available > posted) throw new Error("BALANCE_PROJECTION_INVARIANT");
  return {
    postedMinor: String(posted),
    pendingMinor: current.pendingMinor,
    availableMinor: String(available),
    version: Number(current.version ?? 0) + 1,
    asOf: now
  };
}
var postedChange, reserveChange, releaseChange, captureChange;
var init_balance = __esm({
  "features/sportsbook/domain/balance.ts"() {
    "use strict";
    postedChange = (delta) => ({ postedDelta: delta, availableDelta: delta });
    reserveChange = (amount) => ({ postedDelta: 0n, availableDelta: -amount });
    releaseChange = (amount) => ({ postedDelta: 0n, availableDelta: amount });
    captureChange = (amount) => ({ postedDelta: -amount, availableDelta: 0n });
  }
});

// features/integrations/payment/authorizenet.ts
var authorizenet_exports = {};
__export(authorizenet_exports, {
  cancelPaymentFunction: () => cancelPaymentFunction,
  capturePaymentFunction: () => capturePaymentFunction,
  createPaymentFunction: () => createPaymentFunction,
  generatePaymentLinkFunction: () => generatePaymentLinkFunction,
  getPaymentStatusFunction: () => getPaymentStatusFunction,
  handleWebhookFunction: () => handleWebhookFunction,
  mapTransactionStatus: () => mapTransactionStatus,
  refundPaymentFunction: () => refundPaymentFunction
});
function merchantAuthentication() {
  const name = process.env.AUTHORIZENET_API_LOGIN_ID;
  const transactionKey = process.env.AUTHORIZENET_TRANSACTION_KEY;
  if (!name || !transactionKey) throw new Error("Authorize.net credentials are not configured");
  return { name, transactionKey };
}
async function call(operation, body, refId) {
  const payload = { [operation]: { merchantAuthentication: merchantAuthentication(), ...refId ? { refId: ref(refId) } : {}, ...body } };
  const response = await fetch(endpoint(), {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(3e4),
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`Authorize.net HTTP ${response.status}`);
  const result = JSON.parse((await response.text()).replace(/^\uFEFF/, ""));
  return result;
}
function transactionError(result) {
  const tx = result?.transactionResponse;
  return tx?.errors?.[0]?.errorText || result?.messages?.message?.[0]?.text || "Authorize.net rejected the transaction";
}
function mapTransactionStatus(status3) {
  return STATUS[status3] || "unknown";
}
async function createPaymentFunction({ amount, currency, opaqueData, cart, order, idempotencyKey, captureNow }) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Invalid payment amount");
  if (String(currency || "").toUpperCase() !== "USD") throw new Error("Authorize.net adapter supports USD only");
  if (!opaqueData) {
    return {
      status: "requires_payment_method",
      amount,
      currency: "USD",
      acceptJs: {
        apiLoginId: process.env.AUTHORIZENET_API_LOGIN_ID || "",
        clientKey: process.env.NEXT_PUBLIC_AUTHORIZENET_CLIENT_KEY || "",
        env: isProduction() ? "production" : "test"
      }
    };
  }
  const invoiceNumber = ref(String(order?.displayId || order?.orderNumber || order?.id || cart?.id || idempotencyKey || "order"));
  const result = await call(
    "createTransactionRequest",
    {
      transactionRequest: {
        transactionType: captureNow ? "authCaptureTransaction" : "authOnlyTransaction",
        amount: dollars(amount),
        payment: { opaqueData },
        order: { invoiceNumber }
      }
    },
    idempotencyKey || cart?.id || order?.id
  );
  const tx = result.transactionResponse;
  if (result.messages?.resultCode !== "Ok" || tx?.responseCode !== "1" || !tx?.transId || tx.transId === "0") {
    return { status: "failed", amount, currency: "USD", error: transactionError(result) };
  }
  return {
    status: captureNow ? "succeeded" : "authorized",
    paymentIntentId: String(tx.transId),
    amount,
    currency: "USD",
    data: { transId: tx.transId, authCode: tx.authCode, accountNumber: tx.accountNumber, accountType: tx.accountType }
  };
}
async function capturePaymentFunction({ paymentId, amount, idempotencyKey }) {
  if (!paymentId) throw new Error("Payment reference is required");
  const result = await call(
    "createTransactionRequest",
    { transactionRequest: { transactionType: "priorAuthCaptureTransaction", ...amount ? { amount: dollars(amount) } : {}, refTransId: paymentId } },
    idempotencyKey || paymentId
  );
  const tx = result.transactionResponse;
  if (result.messages?.resultCode === "Ok" && tx?.responseCode === "1") {
    return getPaymentStatusFunction({ paymentId });
  }
  return { status: "unknown", error: transactionError(result) };
}
async function cancelPaymentFunction({ paymentId, idempotencyKey }) {
  if (!paymentId) throw new Error("Payment reference is required");
  const result = await call(
    "createTransactionRequest",
    { transactionRequest: { transactionType: "voidTransaction", refTransId: paymentId } },
    idempotencyKey || `void${paymentId}`
  );
  const ok = result.messages?.resultCode === "Ok" && result.transactionResponse?.responseCode === "1";
  return { status: ok ? "canceled" : "unknown", error: ok ? void 0 : transactionError(result) };
}
async function refundPaymentFunction({ paymentId, amount, currency, idempotencyKey }) {
  if (!paymentId) throw new Error("Payment reference is required");
  const details = await call("getTransactionDetailsRequest", { transId: paymentId });
  const transaction = details.transaction;
  if (!transaction) throw new Error(transactionError(details));
  const settled = transaction.transactionStatus === "settledSuccessfully";
  if (!settled) {
    const voided = await cancelPaymentFunction({ paymentId, idempotencyKey });
    return { ...voided, status: voided.status === "canceled" ? "refunded" : voided.status, amount: cents(transaction.authAmount), currency: "USD", method: "void" };
  }
  const refundAmount = amount ?? cents(transaction.settleAmount);
  const result = await call(
    "createTransactionRequest",
    {
      transactionRequest: {
        transactionType: "refundTransaction",
        amount: dollars(refundAmount),
        payment: { creditCard: { cardNumber: String(transaction.payment?.creditCard?.cardNumber || "").slice(-4), expirationDate: "XXXX" } },
        refTransId: paymentId
      }
    },
    idempotencyKey || `refund${paymentId}`
  );
  const tx = result.transactionResponse;
  const ok = result.messages?.resultCode === "Ok" && tx?.responseCode === "1";
  return { status: ok ? "refunded" : "unknown", amount: refundAmount, currency: currency || "USD", data: tx, error: ok ? void 0 : transactionError(result), method: "refund" };
}
async function findTransIdByInvoice(invoiceNumber) {
  const match = (list9) => (list9 || []).find((t2) => t2?.invoiceNumber === invoiceNumber)?.transId ?? null;
  const unsettled = await call("getUnsettledTransactionListRequest", { sorting: { orderBy: "submitTimeUTC", orderDescending: true }, paging: { limit: 1e3, offset: 1 } });
  const found = match(unsettled?.transactions);
  if (found) return String(found);
  const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 19);
  const batches = await call("getSettledBatchListRequest", { firstSettlementDate: day(-7), lastSettlementDate: day(0) });
  for (const batch of [...batches?.batchList || []].reverse()) {
    const list9 = await call("getTransactionListRequest", { batchId: batch.batchId, sorting: { orderBy: "submitTimeUTC", orderDescending: true }, paging: { limit: 1e3, offset: 1 } });
    const hit = match(list9?.transactions);
    if (hit) return String(hit);
  }
  return null;
}
async function getPaymentStatusFunction({ paymentId }) {
  if (!paymentId) throw new Error("Payment reference is required");
  const transId = /^\d+$/.test(paymentId) ? paymentId : await findTransIdByInvoice(ref(paymentId));
  if (!transId) return { status: "unknown", error: "No Authorize.net transaction for this payment yet" };
  const result = await call("getTransactionDetailsRequest", { transId });
  const transaction = result.transaction;
  if (!transaction) return { status: "unknown", error: transactionError(result) };
  const status3 = mapTransactionStatus(transaction.transactionStatus);
  const amount = status3 === "authorized" ? cents(transaction.authAmount) : cents(transaction.settleAmount || transaction.authAmount);
  return {
    status: status3,
    amount,
    currency: "USD",
    data: { transId: transaction.transId, transactionStatus: transaction.transactionStatus, authAmount: transaction.authAmount, settleAmount: transaction.settleAmount }
  };
}
async function generatePaymentLinkFunction({ paymentId }) {
  if (!isProduction()) return `authorizenet:transaction:${encodeURIComponent(paymentId || "")}`;
  return `https://account.authorize.net/ui/themes/anet/Transaction/TransactionReceipt.aspx?transid=${encodeURIComponent(paymentId || "")}`;
}
async function handleWebhookFunction({ rawBody, headers = {} }) {
  const signatureKey = process.env.AUTHORIZENET_SIGNATURE_KEY;
  if (!signatureKey) throw new Error("Authorize.net webhook signature key is not configured");
  if (!rawBody) throw new Error("Raw webhook body is required");
  const supplied = String(headers["x-anet-signature"] || "").toLowerCase();
  const expected = `sha512=${(0, import_node_crypto15.createHmac)("sha512", signatureKey).update(rawBody).digest("hex")}`;
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !(0, import_node_crypto15.timingSafeEqual)(a, b)) throw new Error("Webhook signature verification failed");
  const event = JSON.parse(rawBody);
  return { isValid: true, event: { ...event, id: event.notificationId }, type: String(event.eventType || ""), resource: event.payload || {} };
}
var import_node_crypto15, isProduction, endpoint, ref, dollars, cents, STATUS;
var init_authorizenet = __esm({
  "features/integrations/payment/authorizenet.ts"() {
    "use strict";
    import_node_crypto15 = require("node:crypto");
    isProduction = () => false;
    endpoint = () => isProduction() ? "https://api.authorize.net/xml/v1/request.api" : "https://apitest.authorize.net/xml/v1/request.api";
    ref = (value) => value.replace(/[^A-Za-z0-9-]/g, "").slice(-20);
    dollars = (minor2) => (minor2 / 100).toFixed(2);
    cents = (value) => Math.round(Number(value) * 100);
    STATUS = {
      authorizedPendingCapture: "authorized",
      capturedPendingSettlement: "succeeded",
      settledSuccessfully: "succeeded",
      refundPendingSettlement: "refunded",
      refundSettledSuccessfully: "refunded",
      voided: "canceled",
      declined: "failed",
      expired: "failed",
      failedReview: "failed",
      generalError: "failed",
      settlementError: "failed",
      communicationError: "unknown",
      underReview: "unknown",
      FDSPendingReview: "unknown",
      FDSAuthorizedPendingReview: "unknown"
    };
  }
});

// features/integrations/payment/real-money-guard.ts
function assertTestStripeKey(key2) {
  if (!/^(sk|rk)_test_/.test(key2)) throw new Error("REAL_MONEY_DISABLED");
}
var init_real_money_guard = __esm({
  "features/integrations/payment/real-money-guard.ts"() {
    "use strict";
  }
});

// features/integrations/payment/stripe.ts
var stripe_exports = {};
__export(stripe_exports, {
  STRIPE_PAYMENT_METHOD_DESCRIPTOR: () => STRIPE_PAYMENT_METHOD_DESCRIPTOR,
  capturePaymentFunction: () => capturePaymentFunction2,
  createPaymentFunction: () => createPaymentFunction2,
  generatePaymentLinkFunction: () => generatePaymentLinkFunction2,
  getPaymentStatusFunction: () => getPaymentStatusFunction2,
  handleWebhookFunction: () => handleWebhookFunction2,
  refundPaymentFunction: () => refundPaymentFunction2,
  stripePublishableKey: () => stripePublishableKey
});
function shape(intent) {
  return {
    status: STATUS2[intent.status] ?? "pending",
    paymentIntentId: intent.id,
    amount: intent.amount_received || intent.amount,
    currency: intent.currency.toUpperCase(),
    data: { id: intent.id, status: intent.status, lastError: intent.last_payment_error?.code ?? null }
  };
}
async function createPaymentFunction2({ amount, currency, idempotencyKey, opaqueData, captureNow = true }) {
  if (!amount || amount <= 0 || !currency) throw new Error("Stripe payment amount and currency are required");
  if (!idempotencyKey) throw new Error("Stripe payment requires an idempotency key");
  if (opaqueData?.dataDescriptor !== STRIPE_PAYMENT_METHOD_DESCRIPTOR || !/^pm_[A-Za-z0-9_]{6,}$/.test(opaqueData.dataValue)) {
    return { status: "failed", paymentIntentId: "", data: { error: "PAYMENT_METHOD_REQUIRED" } };
  }
  const stripe = client();
  try {
    const intent = await stripe.paymentIntents.create(
      {
        amount,
        currency: currency.toLowerCase(),
        payment_method: opaqueData.dataValue,
        confirm: true,
        capture_method: captureNow ? "automatic" : "manual",
        automatic_payment_methods: { enabled: true, allow_redirects: "never" },
        metadata: { idempotency_key: keyMetadata(idempotencyKey) }
      },
      { idempotencyKey: `sportsbook:${idempotencyKey}`.slice(0, 255) }
    );
    return shape(intent);
  } catch (error) {
    if (error instanceof import_stripe.default.errors.StripeCardError) {
      return { status: "failed", paymentIntentId: error.payment_intent?.id ?? "", data: { error: error.code ?? "card_declined" } };
    }
    throw error;
  }
}
async function getPaymentStatusFunction2({ paymentId }) {
  if (!paymentId) throw new Error("Stripe status lookup requires the attempt key");
  const stripe = client();
  if (/^pi_[A-Za-z0-9]+$/.test(paymentId)) return shape(await stripe.paymentIntents.retrieve(paymentId));
  const found = await stripe.paymentIntents.search({ query: `metadata['idempotency_key']:'${keyMetadata(paymentId).replace(/'/g, "\\'")}'`, limit: 1 });
  const intent = found.data[0];
  if (!intent) return { status: "pending", paymentIntentId: "", data: { error: "NOT_FOUND_YET" } };
  return shape(intent);
}
async function capturePaymentFunction2({ paymentId, amount, idempotencyKey }) {
  if (!paymentId) throw new Error("Stripe capture requires a PaymentIntent id");
  const intent = await client().paymentIntents.capture(paymentId, amount ? { amount_to_capture: amount } : {}, idempotencyKey ? { idempotencyKey } : void 0);
  return shape(intent);
}
async function refundPaymentFunction2({ paymentId, amount, idempotencyKey }) {
  if (!paymentId) throw new Error("Stripe refund requires a PaymentIntent id");
  const refund = await client().refunds.create({ payment_intent: paymentId, ...amount ? { amount } : {} }, idempotencyKey ? { idempotencyKey: `refund:${idempotencyKey}`.slice(0, 255) } : void 0);
  return {
    status: refund.status === "succeeded" ? "refunded" : refund.status === "failed" || refund.status === "canceled" ? "failed" : "pending",
    amount: refund.amount,
    currency: refund.currency.toUpperCase(),
    method: "refund",
    data: { transId: refund.id }
  };
}
async function generatePaymentLinkFunction2({ paymentId }) {
  const live = (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_live_");
  return `https://dashboard.stripe.com/${live ? "" : "test/"}payments/${paymentId}`;
}
async function handleWebhookFunction2({ rawBody, headers }) {
  const secret2 = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret2) throw new Error("Stripe webhook secret is not configured");
  if (!rawBody) throw new Error("Raw webhook body is required");
  const event = client().webhooks.constructEvent(rawBody, headers?.["stripe-signature"] ?? "", secret2);
  return { isValid: true, event, type: event.type, resource: event.data.object };
}
function stripePublishableKey() {
  const key2 = process.env.NEXT_PUBLIC_STRIPE_KEY || process.env.STRIPE_PUBLISHABLE_KEY || "";
  return /^pk_(test|live)_/.test(key2) ? key2 : "";
}
var import_stripe, STRIPE_PAYMENT_METHOD_DESCRIPTOR, client, keyMetadata, STATUS2;
var init_stripe = __esm({
  "features/integrations/payment/stripe.ts"() {
    "use strict";
    init_real_money_guard();
    import_stripe = __toESM(require("stripe"));
    STRIPE_PAYMENT_METHOD_DESCRIPTOR = "stripe.payment_method";
    client = () => {
      const key2 = process.env.STRIPE_SECRET_KEY;
      if (!key2) throw new Error("Stripe secret key is not configured");
      assertTestStripeKey(key2);
      return new import_stripe.default(key2, { apiVersion: "2025-08-27.basil", maxNetworkRetries: 2, timeout: 3e4 });
    };
    keyMetadata = (idempotencyKey) => idempotencyKey.slice(0, 255);
    STATUS2 = {
      succeeded: "succeeded",
      canceled: "failed",
      requires_payment_method: "failed",
      processing: "pending",
      requires_action: "pending",
      requires_confirmation: "pending",
      requires_capture: "authorized"
    };
  }
});

// features/integrations/payment/manual.ts
var manual_exports = {};
__export(manual_exports, {
  capturePaymentFunction: () => capturePaymentFunction3,
  createPaymentFunction: () => createPaymentFunction3,
  generatePaymentLinkFunction: () => generatePaymentLinkFunction3,
  getPaymentStatusFunction: () => getPaymentStatusFunction3,
  handleWebhookFunction: () => handleWebhookFunction3,
  refundPaymentFunction: () => refundPaymentFunction3
});
async function createPaymentFunction3(input) {
  if (!Number.isSafeInteger(input.amount) || (input.amount ?? 0) <= 0) throw new Error("Invalid payment amount");
  return { status: "pending", amount: input.amount, currency: input.currency ?? "USD", paymentIntentId: input.idempotencyKey ?? "" };
}
async function capturePaymentFunction3(input) {
  return { status: "succeeded", paymentIntentId: input.paymentId, amount: input.amount, currency: input.currency ?? "USD" };
}
async function refundPaymentFunction3(input) {
  return { status: "unknown", paymentIntentId: input.paymentId, amount: input.amount, currency: input.currency ?? "USD" };
}
async function getPaymentStatusFunction3(input) {
  return { status: "unknown", paymentIntentId: input.paymentId };
}
async function generatePaymentLinkFunction3(input) {
  return { status: "pending", paymentIntentId: input.paymentId };
}
async function handleWebhookFunction3() {
  return { isValid: false };
}
var init_manual = __esm({
  "features/integrations/payment/manual.ts"() {
    "use strict";
  }
});

// features/integrations/payment/index.ts
var paymentProviderAdapters;
var init_payment = __esm({
  "features/integrations/payment/index.ts"() {
    "use strict";
    paymentProviderAdapters = {
      authorizenet: () => Promise.resolve().then(() => (init_authorizenet(), authorizenet_exports)),
      stripe: () => Promise.resolve().then(() => (init_stripe(), stripe_exports)),
      manual: () => Promise.resolve().then(() => (init_manual(), manual_exports))
    };
  }
});

// features/keystone/utils/paymentProviderAdapter.ts
async function refundPaymentProvider(provider, reference, amountMinor, idempotencyKey) {
  if (provider.status !== "ACTIVE") throw new Error("PAYMENT_PROVIDER_UNAVAILABLE");
  if (provider.adapterId === "manual") return { status: "SUCCEEDED", externalRef: `cash-return:${reference || idempotencyKey}`, method: "cash" };
  if (provider.adapterId !== "authorizenet" && provider.adapterId !== "stripe" || !reference) throw new Error("PAYMENT_ADAPTER_UNSUPPORTED");
  const adapter = await paymentProviderAdapters[provider.adapterId]();
  const result = await adapter.refundPaymentFunction({ paymentId: reference, amount: Number(amountMinor), currency: "USD", idempotencyKey });
  if (result.status === "refunded") return { status: "SUCCEEDED", externalRef: String(result.data?.transId && result.data.transId !== "0" ? result.data.transId : reference), method: result.method };
  return { status: result.status === "failed" ? "FAILED" : "UNKNOWN", externalRef: "" };
}
var init_paymentProviderAdapter = __esm({
  "features/keystone/utils/paymentProviderAdapter.ts"() {
    "use strict";
    init_payment();
  }
});

// features/sportsbook/customer/funding.ts
async function lockedProjection(tx, tenantId, accountId) {
  const current = await tx.balanceProjection.findFirst({ where: { tenantId, accountId }, orderBy: { version: "desc" } });
  if (!current) return null;
  await tx.$queryRaw`SELECT id FROM "BalanceProjection" WHERE id = ${current.id} FOR UPDATE`;
  return tx.balanceProjection.findFirst({ where: { tenantId, accountId }, orderBy: { version: "desc" } });
}
async function applyPaymentOutcome(tx, current, outcome, now) {
  const tenantId = current.tenantId;
  const amountMinor = BigInt(current.amountMinor);
  const [cash, clearing] = await Promise.all([
    tx.ledgerAccount.findFirst({ where: { tenantId, playerId: current.playerId, key: "PLAYER_CASH", currency: current.currency } }),
    tx.ledgerAccount.findFirst({ where: { tenantId, playerId: null, key: "PAYMENT_CLEARING", currency: current.currency } })
  ]);
  if (!cash || !clearing) throw new Error("PAYMENT_LEDGER_UNAVAILABLE");
  let status3 = outcome.status;
  if (outcome.status === "SUCCEEDED") {
    const deposit = current.type === "DEPOSIT";
    const journalKey = !deposit && isCustomerOrigin(current) ? `withdrawal:${current.idempotencyKey}` : `payment:${current.idempotencyKey}`;
    if (await tx.journalTransaction.findFirst({ where: { tenantId, idempotencyKey: journalKey } })) throw new Error("JOURNAL_ALREADY_POSTED");
    const journal = await tx.journalTransaction.create({ data: { tenantId, type: deposit ? "DEPOSIT" : "WITHDRAWAL", idempotencyKey: journalKey, correlationId: current.id, status: "POSTED", effectiveAt: now } });
    await tx.journalEntry.createMany({ data: [
      { tenantId, transactionId: journal.id, accountId: clearing.id, side: deposit ? "DEBIT" : "CREDIT", amountMinor: current.amountMinor, currency: current.currency },
      { tenantId, transactionId: journal.id, accountId: cash.id, side: deposit ? "CREDIT" : "DEBIT", amountMinor: current.amountMinor, currency: current.currency }
    ] });
    if (!deposit) {
      const captured = await tx.hold.updateMany({ where: { id: current.holdId ?? "", tenantId, status: "ACTIVE" }, data: { status: "CAPTURED", version: { increment: 1 } } });
      if (captured.count !== 1) throw new Error("WITHDRAWAL_HOLD_NOT_ACTIVE");
    }
    const projection = await lockedProjection(tx, tenantId, cash.id);
    if (!projection) throw new Error("PAYMENT_LEDGER_UNAVAILABLE");
    await tx.balanceProjection.create({ data: { tenantId, accountId: cash.id, ...nextProjection(projection, deposit ? postedChange(amountMinor) : captureChange(amountMinor), now) } });
  } else if (outcome.status === "FAILED") {
    if (current.type === "WITHDRAWAL" && current.holdId) {
      const released = await tx.hold.updateMany({ where: { id: current.holdId, tenantId, status: "ACTIVE" }, data: { status: "RELEASED", version: { increment: 1 } } });
      if (released.count === 1) {
        const projection = await lockedProjection(tx, tenantId, cash.id);
        if (!projection) throw new Error("PAYMENT_LEDGER_UNAVAILABLE");
        await tx.balanceProjection.create({ data: { tenantId, accountId: cash.id, ...nextProjection(projection, releaseChange(amountMinor), now) } });
      }
    }
  } else {
    status3 = outcome.status === "PROCESSING" ? "PROCESSING" : "UNKNOWN";
  }
  const definitive = status3 === "SUCCEEDED" || status3 === "FAILED";
  const intent = await tx.paymentIntent.update({ where: { id: current.id }, data: { status: status3, completedAt: definitive ? now : null, ...outcome.externalRef ? { providerSessionReference: outcome.externalRef } : {} } });
  const attempt = await tx.paymentAttempt.findFirst({ where: { tenantId, paymentIntentId: current.id }, orderBy: { attempt: "desc" } });
  if (attempt) await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { status: status3 === "PROCESSING" ? "PENDING" : status3, reasonCode: outcome.reasonCode, ...outcome.externalRef ? { externalReference: outcome.externalRef } : {} } });
  return { status: status3, intent };
}
var isCustomerOrigin;
var init_funding = __esm({
  "features/sportsbook/customer/funding.ts"() {
    "use strict";
    init_paymentProviderAdapter();
    init_auth();
    init_errors();
    init_transaction();
    init_audit();
    init_currency();
    init_balance();
    init_idempotency();
    isCustomerOrigin = (intent) => /^customer(-withdrawal)?:/.test(String(intent.idempotencyKey ?? ""));
  }
});

// features/keystone/mutations/sportsbook-checkout.ts
async function lockedProjection2(tx, tenantId, accountId) {
  const current = await tx.balanceProjection.findFirst({ where: { tenantId, accountId }, orderBy: { version: "desc" } });
  if (!current) throw new Error("WALLET_UNAVAILABLE");
  await tx.$queryRaw`SELECT id FROM "BalanceProjection" WHERE id = ${current.id} FOR UPDATE`;
  return tx.balanceProjection.findFirst({ where: { tenantId, accountId }, orderBy: { version: "desc" } });
}
var graphql4, sportsbookCheckoutTypeDefs, reasonOf2, journalOf, sportsbookCheckoutResolvers;
var init_sportsbook_checkout = __esm({
  "features/keystone/mutations/sportsbook-checkout.ts"() {
    "use strict";
    init_ledger();
    init_balance();
    init_paymentProviderAdapter();
    init_approval_control();
    init_funding();
    init_sportsbook();
    graphql4 = String.raw;
    sportsbookCheckoutTypeDefs = graphql4`
  extend type Mutation {
    voidWager(wagerId: ID!, reason: String!): ID!
    refundDeposit(paymentId: ID!, reason: String!): ID!
    confirmCageDeposit(reference: String!): ID!
    rejectCageDeposit(reference: String!, reason: String!): ID!
  }
`;
    reasonOf2 = (value) => {
      const reason = String(value ?? "").trim();
      if (reason.length < 3 || reason.length > 500) throw new Error("REASON_REQUIRED");
      return reason;
    };
    journalOf = (row) => ({
      idempotencyKey: row.idempotencyKey,
      type: row.type,
      entries: row.from_JournalEntry_transaction.map((entry) => ({ accountId: entry.accountId, currency: entry.currency, side: entry.side, amount: BigInt(entry.amountMinor) }))
    });
    sportsbookCheckoutResolvers = {
      Mutation: {
        voidWager: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageRisk");
          const reason = reasonOf2(a.reason);
          return serializable2(context.prisma, async (tx) => {
            const actorId = await assertCurrentActor(tx, context, tenantId, "canManageRisk");
            await lockWagerForSettlement(tx, tenantId, a.wagerId);
            const wager = await tx.wager.findFirst({ where: { id: a.wagerId, tenantId } });
            if (!wager) throw new Error("Not found");
            if (wager.status === "VOID") return wager.id;
            if (!["ACCEPTED", "OPEN"].includes(String(wager.status))) throw new Error("WAGER_NOT_VOIDABLE");
            if (wager.bonusAwardId) throw new Error("BONUS_WAGER_VOID_UNSUPPORTED");
            if (await tx.settlement.findFirst({ where: { tenantId, wagerId: wager.id } })) throw new Error("WAGER_ALREADY_SETTLED");
            const stakeJournal = await tx.journalTransaction.findFirst({ where: { tenantId, correlationId: wager.id, type: "WAGER_STAKE" }, include: { from_JournalEntry_transaction: true } });
            if (!stakeJournal) throw new Error("STAKE_JOURNAL_NOT_FOUND");
            const original = journalOf(stakeJournal);
            const cashEntry = original.entries.find((entry) => entry.side === "DEBIT");
            if (!cashEntry) throw new Error("STAKE_JOURNAL_NOT_FOUND");
            const stake = BigInt(wager.stakeMinor);
            const now = /* @__PURE__ */ new Date();
            await postJournal(tx, tenantId, reverseJournal(original, `void:${wager.id}`), wager.id);
            const projection = await lockedProjection2(tx, tenantId, cashEntry.accountId);
            await tx.balanceProjection.create({ data: { tenantId, accountId: cashEntry.accountId, ...nextProjection(projection, postedChange(stake), now) } });
            await tx.hold.updateMany({ where: { tenantId, purposeType: "WAGER", purposeId: wager.id }, data: { status: "RELEASED", version: { increment: 1 } } });
            const allocations = await tx.wagerExposureAllocation.findMany({ where: { tenantId, wagerId: wager.id } });
            for (const allocation of allocations) {
              const position = await tx.exposurePosition.findFirst({ where: { tenantId, scopeType: "MARKET", scopeId: allocation.marketId, currency: wager.currency } });
              if (position) {
                const less = (value, by) => {
                  const next = BigInt(value) - BigInt(by);
                  return String(next < 0n ? 0n : next);
                };
                await tx.exposurePosition.update({ where: { id: position.id }, data: { stakeMinor: less(position.stakeMinor, allocation.remainingStakeMinor), liabilityMinor: less(position.liabilityMinor, allocation.remainingLiabilityMinor), version: { increment: 1 }, asOf: now } });
              }
              await tx.wagerExposureAllocation.update({ where: { id: allocation.id }, data: { remainingStakeMinor: "0", remainingLiabilityMinor: "0", status: "CLOSED", version: { increment: 1 } } });
            }
            await tx.wagerPart.updateMany({ where: { tenantId, wagerId: wager.id }, data: { status: "VOID" } });
            await tx.wager.update({ where: { id: wager.id }, data: { status: "VOID" } });
            await tx.wagerStatusEvent.create({ data: { tenantId, wagerId: wager.id, fromStatus: String(wager.status), toStatus: "VOID", reasonCode: "OPERATOR_VOID", actorId, effectiveAt: now } });
            await appendAudit(tx, tenantId, actorId, "wager.voided", "Wager", wager.id, reason, { stakeMinor: wager.stakeMinor, currency: wager.currency, refundedToWallet: true });
            return wager.id;
          });
        },
        // Cash received at the cage: posts the deposit journal and credits the wallet exactly once.
        confirmCageDeposit: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageFinance");
          const reference = String(a.reference ?? "").trim().toUpperCase();
          if (!/^CG-[A-Z0-9]{6}$/.test(reference)) throw new Error("INVALID_REFERENCE");
          return serializable2(context.prisma, async (tx) => {
            const actorId = await assertCurrentActor(tx, context, tenantId, "canManageFinance");
            const found = await tx.paymentIntent.findFirst({ where: { tenantId, type: "DEPOSIT", providerSessionReference: reference, paymentMethodReference: "cage-cash" } });
            if (!found) throw new Error("Not found");
            await tx.$queryRaw`SELECT id FROM "PaymentIntent" WHERE id = ${found.id} AND tenant = ${tenantId} FOR UPDATE`;
            const intent = await tx.paymentIntent.findFirst({ where: { id: found.id, tenantId } });
            if (intent.status === "SUCCEEDED") return intent.id;
            if (intent.status !== "PENDING") throw new Error("DEPOSIT_NOT_PENDING");
            const result = await applyPaymentOutcome(tx, intent, { status: "SUCCEEDED", externalRef: reference, reasonCode: "CAGE_CASH_RECEIVED" }, /* @__PURE__ */ new Date());
            await appendAudit(tx, tenantId, actorId, "cage_deposit.confirmed", "PaymentIntent", intent.id, "CASH_RECEIVED", { reference, amountMinor: intent.amountMinor, currency: intent.currency, status: result.status });
            return intent.id;
          });
        },
        rejectCageDeposit: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageFinance");
          const reference = String(a.reference ?? "").trim().toUpperCase();
          const reason = reasonOf2(a.reason);
          return serializable2(context.prisma, async (tx) => {
            const actorId = await assertCurrentActor(tx, context, tenantId, "canManageFinance");
            const found = await tx.paymentIntent.findFirst({ where: { tenantId, type: "DEPOSIT", providerSessionReference: reference, paymentMethodReference: "cage-cash" } });
            if (!found) throw new Error("Not found");
            await tx.$queryRaw`SELECT id FROM "PaymentIntent" WHERE id = ${found.id} AND tenant = ${tenantId} FOR UPDATE`;
            const intent = await tx.paymentIntent.findFirst({ where: { id: found.id, tenantId } });
            if (intent.status === "FAILED") return intent.id;
            if (intent.status !== "PENDING") throw new Error("DEPOSIT_NOT_PENDING");
            await applyPaymentOutcome(tx, intent, { status: "FAILED", externalRef: reference, reasonCode: "CAGE_CASH_NOT_RECEIVED" }, /* @__PURE__ */ new Date());
            await appendAudit(tx, tenantId, actorId, "cage_deposit.rejected", "PaymentIntent", intent.id, reason, { reference });
            return intent.id;
          });
        },
        refundDeposit: async (_r, a, context) => {
          const tenantId = await requireTenant(context, "canManageFinance");
          const reason = reasonOf2(a.reason);
          const refundKey = `refund:${a.paymentId}`;
          const prepared = await serializable2(context.prisma, async (tx) => {
            const actorId = await assertCurrentActor(tx, context, tenantId, "canManageFinance");
            await tx.$queryRaw`SELECT id FROM "PaymentIntent" WHERE id = ${a.paymentId} AND tenant = ${tenantId} FOR UPDATE`;
            const deposit = await tx.paymentIntent.findFirst({ where: { id: a.paymentId, tenantId, type: "DEPOSIT" }, include: { providerConnection: true } });
            if (!deposit) throw new Error("Not found");
            const existing = await tx.paymentIntent.findFirst({ where: { tenantId, idempotencyKey: refundKey } });
            if (existing?.status === "SUCCEEDED") return { done: existing.id };
            if (deposit.status !== "SUCCEEDED" && !(deposit.status === "CANCELLED" && existing)) throw new Error("DEPOSIT_NOT_REFUNDABLE");
            if (!deposit.providerConnection || deposit.providerConnection.tenantId !== tenantId) throw new Error("PAYMENT_PROVIDER_UNAVAILABLE");
            const cash = await tx.ledgerAccount.findFirst({ where: { tenantId, playerId: deposit.playerId, key: "PLAYER_CASH", currency: deposit.currency } });
            if (!cash) throw new Error("WALLET_UNAVAILABLE");
            const projection = await lockedProjection2(tx, tenantId, cash.id);
            const hold = await tx.hold.findFirst({ where: { tenantId, purposeType: "REFUND", purposeId: refundKey } });
            if (hold?.status !== "ACTIVE" && !(existing && !hold)) {
              if (BigInt(projection.availableMinor) < BigInt(deposit.amountMinor)) throw new Error("INSUFFICIENT_WALLET_FUNDS");
              if (hold) await tx.hold.update({ where: { id: hold.id }, data: { status: "ACTIVE", version: { increment: 1 } } });
              else await tx.hold.create({ data: { tenantId, accountId: cash.id, purposeType: "REFUND", purposeId: refundKey, amountMinor: String(deposit.amountMinor), status: "ACTIVE", expiresAt: null, version: 1 } });
              await tx.balanceProjection.create({ data: { tenantId, accountId: cash.id, ...nextProjection(projection, reserveChange(BigInt(deposit.amountMinor))) } });
            }
            const intent = existing ?? await tx.paymentIntent.create({ data: {
              tenantId,
              playerId: deposit.playerId,
              providerConnectionId: deposit.providerConnectionId,
              type: "REFUND",
              amountMinor: deposit.amountMinor,
              feeMinor: "0",
              currency: deposit.currency,
              idempotencyKey: refundKey,
              paymentMethodReference: deposit.paymentMethodReference,
              providerSessionReference: "",
              status: "PROCESSING",
              riskEvidence: { refundOf: deposit.id, reason, actorId }
            } });
            return { done: null, depositId: deposit.id, intentId: intent.id, provider: deposit.providerConnection, reference: String(deposit.providerSessionReference ?? ""), amountMinor: String(deposit.amountMinor), currency: String(deposit.currency), actorId };
          });
          if (prepared.done) return prepared.done;
          const p2 = prepared;
          let outcome = { status: "UNKNOWN", externalRef: "" };
          try {
            outcome = await refundPaymentProvider(p2.provider, p2.reference, p2.amountMinor, refundKey);
          } catch {
          }
          if (outcome.status !== "SUCCEEDED") {
            await serializable2(context.prisma, async (tx) => {
              await tx.paymentIntent.updateMany({ where: { id: p2.intentId, tenantId, status: { in: ["PROCESSING", "PENDING", "UNKNOWN"] } }, data: { status: outcome.status === "FAILED" ? "FAILED" : "UNKNOWN" } });
              if (outcome.status !== "FAILED") return;
              const hold = await tx.hold.findFirst({ where: { tenantId, purposeType: "REFUND", purposeId: refundKey, status: "ACTIVE" } });
              if (!hold) return;
              await tx.hold.update({ where: { id: hold.id }, data: { status: "RELEASED", version: { increment: 1 } } });
              const projection = await lockedProjection2(tx, tenantId, hold.accountId);
              await tx.balanceProjection.create({ data: { tenantId, accountId: hold.accountId, ...nextProjection(projection, releaseChange(BigInt(hold.amountMinor))) } });
            });
            throw new Error("REFUND_NOT_CONFIRMED");
          }
          return serializable2(context.prisma, async (tx) => {
            await tx.$queryRaw`SELECT id FROM "PaymentIntent" WHERE id = ${p2.depositId} AND tenant = ${tenantId} FOR UPDATE`;
            const refund = await tx.paymentIntent.findFirst({ where: { id: p2.intentId, tenantId } });
            if (refund?.status === "SUCCEEDED") return refund.id;
            const depositJournal = await tx.journalTransaction.findFirst({ where: { tenantId, correlationId: p2.depositId, type: "DEPOSIT" }, include: { from_JournalEntry_transaction: true } });
            if (!depositJournal) throw new Error("DEPOSIT_JOURNAL_NOT_FOUND");
            const original = journalOf(depositJournal);
            const cashEntry = original.entries.find((entry) => entry.side === "CREDIT");
            if (!cashEntry) throw new Error("DEPOSIT_JOURNAL_NOT_FOUND");
            const now = /* @__PURE__ */ new Date();
            await postJournal(tx, tenantId, reverseJournal(original, `deposit-refund:${p2.depositId}`), p2.depositId);
            const projection = await lockedProjection2(tx, tenantId, cashEntry.accountId);
            const hold = await tx.hold.findFirst({ where: { tenantId, purposeType: "REFUND", purposeId: refundKey, status: "ACTIVE" } });
            if (hold) await tx.hold.update({ where: { id: hold.id }, data: { status: "CAPTURED", version: { increment: 1 } } });
            else if (BigInt(projection.availableMinor) < BigInt(p2.amountMinor)) throw new Error("INSUFFICIENT_WALLET_FUNDS");
            await tx.balanceProjection.create({ data: { tenantId, accountId: cashEntry.accountId, ...nextProjection(projection, hold ? captureChange(BigInt(p2.amountMinor)) : postedChange(-BigInt(p2.amountMinor)), now) } });
            await tx.paymentIntent.update({ where: { id: p2.intentId }, data: { status: "SUCCEEDED", completedAt: now, providerSessionReference: outcome.externalRef } });
            await tx.paymentAttempt.create({ data: { tenantId, paymentIntentId: p2.intentId, attempt: 1, externalReference: outcome.externalRef, status: "SUCCEEDED", reasonCode: outcome.method === "void" ? "PROCESSOR_VOID" : "PROCESSOR_REFUND" } });
            await tx.paymentIntent.update({ where: { id: p2.depositId }, data: { status: "CANCELLED" } });
            await appendAudit(tx, tenantId, p2.actorId, "deposit.refunded", "PaymentIntent", p2.depositId, reason, { refundIntentId: p2.intentId, amountMinor: p2.amountMinor, currency: p2.currency, externalReference: outcome.externalRef });
            return p2.intentId;
          });
        }
      }
    };
  }
});

// features/keystone/mutations/index.ts
function scopeEmailMutations(schema) {
  const fields = schema.getMutationType()?.getFields() ?? {};
  for (const name of EMAIL_SCOPED_MUTATIONS) {
    const field = fields[name];
    const resolve = field?.resolve;
    if (!field || !resolve) continue;
    field.resolve = async (root, args, context, info) => {
      const raw = String(args?.email ?? "");
      const tenantId = await operatorLoginTenant(context.prisma, raw) ?? await operatorLoginTenant(context.prisma, raw.trim().toLowerCase());
      return runWithTenantScope(tenantId, () => resolve(root, args, context, info));
    };
  }
  return schema;
}
function extendGraphqlSchema(baseSchema) {
  return scopeEmailMutations((0, import_schema.mergeSchemas)({
    schemas: [baseSchema],
    typeDefs: [graphql5`
      type Query {
        redirectToInit: Boolean
      }
    `, createInitialUserTypeDefs, sportsbookTypeDefs, sportsbookFullTypeDefs, sportsbookCheckoutTypeDefs],
    resolvers: [{
      Query: {
        redirectToInit: redirectToInit_default
      },
      Mutation: {
        createInitialUser
      }
    }, sportsbookResolvers, sportsbookFullResolvers, sportsbookCheckoutResolvers]
  }));
}
var import_schema, graphql5, EMAIL_SCOPED_MUTATIONS;
var init_mutations = __esm({
  "features/keystone/mutations/index.ts"() {
    "use strict";
    import_schema = require("@graphql-tools/schema");
    init_identity_bootstrap();
    init_tenant_scope();
    init_redirectToInit();
    init_createInitialUser();
    init_sportsbook();
    init_sportsbook_full();
    init_sportsbook_checkout();
    graphql5 = String.raw;
    EMAIL_SCOPED_MUTATIONS = ["authenticateUserWithPassword", "sendUserPasswordResetLink", "redeemUserPasswordResetToken"];
  }
});

// features/keystone/prisma-contract.ts
function requireModelRelations(schema, model, fields) {
  const start = schema.indexOf(`model ${model} {`);
  if (start < 0) throw new Error(`Prisma contract model is missing: ${model}`);
  const end = schema.indexOf("\n}", start);
  if (end < 0) throw new Error(`Prisma contract model is malformed: ${model}`);
  const block = schema.slice(start, end).split("\n").map((line) => {
    const trimmed = line.trimStart();
    for (const field of fields) {
      if (trimmed.startsWith(`${field} `) && line.includes("?") && line.includes("@relation")) return line.replace("?", "");
      if (trimmed.startsWith(`${field}Id `) && line.includes("String?")) return line.replace("String?", "String");
    }
    return line;
  }).join("\n");
  return `${schema.slice(0, start)}${block}${schema.slice(end)}`;
}
function addToModel(schema, model, additions) {
  const start = schema.indexOf(`model ${model} {`);
  if (start < 0) throw new Error(`Prisma contract model is missing: ${model}`);
  const end = schema.indexOf("\n}", start);
  if (end < 0) throw new Error(`Prisma contract model is malformed: ${model}`);
  const missing = additions.filter((addition) => !schema.slice(start, end).includes(addition));
  if (!missing.length) return schema;
  return `${schema.slice(0, end)}

  ${missing.join("\n  ")}${schema.slice(end)}`;
}
function extendSportsbookPrismaSchema(input) {
  let schema = input;
  for (const [model, fields] of Object.entries(requiredRelations)) schema = requireModelRelations(schema, model, fields);
  for (const [model, attributes] of Object.entries(modelAttributes)) {
    schema = addToModel(schema, model, attributes);
  }
  schema = addToModel(schema, "User", [
    'retainedStarterTodos RetainedStarterTodo[] @relation("RetainedStarterTodo_assignedTo")'
  ]);
  if (!schema.includes("model RetainedStarterTodo {")) schema += retainedStarterModels;
  return schema;
}
var modelAttributes, fullTenantModels, requiredRelations, retainedStarterModels;
var init_prisma_contract = __esm({
  "features/keystone/prisma-contract.ts"() {
    "use strict";
    modelAttributes = {
      Brand: [
        '@@unique([domain], map: "Brand_domain_uq")'
      ],
      BalanceProjection: [
        '@@unique([tenantId, accountId, version], map: "BalanceProjection_account_version_uq")'
      ],
      Hold: [
        '@@unique([tenantId, purposeType, purposeId], map: "Hold_tenant_purpose_key")'
      ],
      InboxMessage: [
        '@@unique([tenantId, messageKey], map: "InboxMessage_tenant_message_key")'
      ],
      JournalTransaction: [
        '@@unique([tenantId, idempotencyKey], map: "JournalTransaction_tenant_idempotency_key")',
        '@@unique([tenantId, reversalOfId], map: "JournalTransaction_tenant_reversal_uq")'
      ],
      PaymentIntent: [
        '@@unique([tenantId, idempotencyKey], map: "PaymentIntent_tenant_idempotency_key")'
      ],
      PriceSnapshot: [
        '@@index([selectionId, receivedAt(sort: Desc)], map: "PriceSnapshot_current_idx")',
        '@@unique([tenantId, selectionId, sequence], map: "PriceSnapshot_selection_sequence_uq")'
      ],
      ProviderEntityMapping: [
        '@@unique([tenantId, providerConnectionId, entityType, externalId], map: "ProviderEntityMapping_external_uq")'
      ],
      ResultVersion: [
        '@@unique([tenantId, eventId, version], map: "ResultVersion_event_version_uq")'
      ],
      Settlement: [
        '@@unique([tenantId, inputHash], map: "Settlement_tenant_input_uq")',
        '@@unique([tenantId, wagerId, version], map: "Settlement_wager_version_uq")',
        '@@unique([tenantId, reversalOfId], map: "Settlement_tenant_reversal_uq")'
      ],
      Wager: [
        '@@unique([tenantId, idempotencyKey], map: "Wager_tenant_idempotency_key")'
      ],
      WebhookReplay: [
        '@@unique([providerConnectionId, messageHash], map: "WebhookReplay_connection_hash_uq")'
      ],
      LegalEntity: [
        '@@unique([tenantId, countryCode, registrationReference], map: "LegalEntity_registration_uq")'
      ],
      TenantCurrency: [
        '@@unique([tenantId, currencyId], map: "TenantCurrency_currency_uq")'
      ],
      JurisdictionPolicyVersion: [
        '@@unique([tenantId, jurisdictionId, version], map: "JurisdictionPolicyVersion_scope_version_uq")'
      ],
      HouseRuleVersion: [
        '@@unique([tenantId, name, version], map: "HouseRuleVersion_name_version_uq")'
      ],
      FeatureFlag: [
        '@@unique([tenantId, key, scopeType, scopeId], map: "FeatureFlag_scope_uq")'
      ],
      ConfigDefinition: [
        '@@unique([tenantId, key], map: "ConfigDefinition_key_uq")'
      ],
      BrandLocale: [
        '@@unique([tenantId, brandId, locale, termsVersion], map: "BrandLocale_terms_uq")'
      ],
      OperatorChannel: [
        '@@unique([tenantId, key], map: "OperatorChannel_key_uq")'
      ],
      Region: [
        '@@unique([tenantId, key], map: "Region_key_uq")'
      ],
      Season: [
        '@@unique([tenantId, competitionId, key], map: "Season_competition_key_uq")'
      ],
      CompetitionStage: [
        '@@unique([tenantId, seasonId, key], map: "CompetitionStage_season_key_uq")'
      ],
      Venue: [
        '@@unique([tenantId, key], map: "Venue_key_uq")'
      ],
      MarketDefinition: [
        '@@unique([tenantId, key, version], map: "MarketDefinition_key_version_uq")'
      ],
      CorrelationGroup: [
        '@@unique([tenantId, key, version], map: "CorrelationGroup_key_version_uq")'
      ],
      WagerPart: [
        '@@unique([tenantId, wagerId, partIndex], map: "WagerPart_wager_index_uq")'
      ],
      WagerExposureAllocation: [
        '@@unique([tenantId, wagerId, marketId], map: "WagerExposureAllocation_wager_market_uq")'
      ],
      SettlementRun: [
        '@@unique([tenantId, inputHash], map: "SettlementRun_input_uq")'
      ],
      CashOutAcceptance: [
        '@@unique([tenantId, idempotencyKey], map: "CashOutAcceptance_idempotency_uq")'
      ],
      Promotion: [
        '@@unique([tenantId, key], map: "Promotion_key_uq")'
      ],
      PromotionRuleVersion: [
        '@@unique([tenantId, promotionId, version], map: "PromotionRuleVersion_promotion_version_uq")'
      ],
      BonusAward: [
        '@@unique([tenantId, idempotencyKey], map: "BonusAward_idempotency_uq")'
      ],
      BonusTransaction: [
        '@@unique([tenantId, idempotencyKey], map: "BonusTransaction_idempotency_uq")'
      ],
      PromotionRedemption: [
        '@@unique([tenantId, playerId, promotionId, idempotencyKey], map: "PromotionRedemption_player_key_uq")'
      ],
      CustomerFavorite: [
        '@@unique([tenantId, playerId, targetType, targetId], map: "CustomerFavorite_target_uq")'
      ],
      CustomerQuoteLegTerms: [
        '@@unique([quoteKey, legIndex], map: "CustomerQuoteLegTerms_quote_index_uq")'
      ],
      ScreeningHit: [
        '@@unique([tenantId, providerConnectionId, screeningType, matchToken], map: "ScreeningHit_provider_match_uq")'
      ],
      AffiliateAttribution: [
        '@@unique([tenantId, playerId, campaignReference], map: "AffiliateAttribution_campaign_uq")'
      ],
      PamSubjectMapping: [
        '@@unique([tenantId, providerConnectionId, externalSubjectDigest], map: "PamSubjectMapping_subject_uq")'
      ],
      WebhookEndpoint: [
        '@@unique([tenantId, url], map: "WebhookEndpoint_url_uq")'
      ],
      WebhookDelivery: [
        '@@unique([tenantId, deliveryId], map: "WebhookDelivery_delivery_uq")',
        '@@index([status, availableAt], map: "WebhookDelivery_claim_idx")'
      ],
      IntegrationDeliveryAttempt: [
        '@@unique([tenantId, deliveryId, attempt], map: "IntegrationDeliveryAttempt_number_uq")'
      ]
    };
    fullTenantModels = [
      "AccessReview",
      "AccountClosure",
      "AdapterCertificationRun",
      "AffiliateAttribution",
      "AffordabilityAssessment",
      "BonusAward",
      "BonusTransaction",
      "BrandLocale",
      "CampaignBudget",
      "CashOutAcceptance",
      "CompetitionStage",
      "ConfigDefinition",
      "CorrelationGroup",
      "CorrelationRule",
      "CustomerCredential",
      "CustomerDevice",
      "CustomerFavorite",
      "CustomerPrivacyRequest",
      "CustomerQuoteLegTerms",
      "CustomerRecoveryToken",
      "DataExport",
      "EventScheduleChange",
      "FeatureFlag",
      "FeedHealthSnapshot",
      "HouseRuleVersion",
      "IntegrityCase",
      "JurisdictionPolicyVersion",
      "LegalEntity",
      "LedgerAdjustmentRequest",
      "MarketDefinition",
      "Notification",
      "OperatorChannel",
      "PamSubjectMapping",
      "PlayerStatement",
      "Promotion",
      "PromotionRedemption",
      "PromotionRuleVersion",
      "ProviderHealthSample",
      "Region",
      "ReportArtifact",
      "RetentionExecution",
      "RetentionPolicyVersion",
      "SafeguardingAccount",
      "SafeguardingReconciliation",
      "Season",
      "SettlementLine",
      "SettlementRun",
      "SupportCase",
      "SupportCaseEvent",
      "TaxRuleVersion",
      "TenantCurrency",
      "TraderOverride",
      "TradingReplayRun",
      "Venue",
      "WagerPart",
      "WagerExposureAllocation",
      "ScreeningHit",
      "WebhookEndpoint",
      "WebhookDelivery",
      "IntegrationDeliveryAttempt"
    ];
    requiredRelations = Object.fromEntries(fullTenantModels.map((model) => [model, ["tenant"]]));
    Object.assign(requiredRelations, {
      CustomerCredential: ["tenant", "player"],
      CustomerDevice: ["tenant", "player"],
      CustomerFavorite: ["tenant", "player"],
      CustomerQuoteLegTerms: ["tenant", "player", "quote"],
      CustomerRecoveryToken: ["tenant", "player"],
      WagerPart: ["tenant", "wager"],
      WagerExposureAllocation: ["tenant", "wager", "market"],
      SettlementRun: ["tenant", "resultVersion"],
      SettlementLine: ["tenant", "settlement"],
      CashOutAcceptance: ["tenant", "offer", "wager", "player", "journalTransaction"],
      PromotionRuleVersion: ["tenant", "promotion"],
      CampaignBudget: ["tenant", "promotion"],
      BonusAward: ["tenant", "promotion", "ruleVersion", "player"],
      BonusTransaction: ["tenant", "award"],
      PromotionRedemption: ["tenant", "promotion", "ruleVersion", "player"],
      SafeguardingReconciliation: ["tenant", "safeguardingAccount"],
      LedgerAdjustmentRequest: ["tenant", "account", "approvalRequest"],
      SupportCase: ["tenant", "player"],
      SupportCaseEvent: ["tenant", "supportCase"],
      ScreeningHit: ["tenant", "amlCase", "providerConnection"],
      WebhookDelivery: ["tenant", "endpoint"],
      IntegrationDeliveryAttempt: ["tenant", "delivery"]
    });
    retainedStarterModels = String.raw`
// RETAINED UPGRADE DATA ONLY. These tables are not Keystone lists and are not
// exposed through GraphQL/Admin UI. They remain modeled so Prisma migration
// generation cannot mistake historical starter data for removable drift.
model RetainedStarterTodo {
  id                   String                         @id @default(cuid())
  label                String                         @default("")
  description          Json                           @default("[{\"type\":\"paragraph\",\"children\":[{\"text\":\"\"}]}]")
  isComplete           Boolean                        @default(false)
  status               String?                        @default("todo")
  priority             Int?                           @default(1)
  tags                 Json                           @default("[]")
  dueDate              DateTime?
  weight               Float?                         @default(1)
  budget               Decimal?                       @default("0.00") @postgresql.Decimal(10, 2)
  isPrivate            Boolean                        @default(false)
  largeNumber          BigInt?
  metadata             Json?
  secretNote           String?
  coverImage_id        String?
  coverImage_filesize  Int?
  coverImage_width     Int?
  coverImage_height    Int?
  coverImage_extension String?
  assignedTo           User?                          @relation("RetainedStarterTodo_assignedTo", fields: [assignedToId], references: [id])
  assignedToId         String?                        @map("assignedTo")
  imageLinks           RetainedStarterTodoImageLink[]

  @@index([assignedToId], map: "Todo_assignedTo_idx")
  @@map("Todo")
}

model RetainedStarterTodoImage {
  id              String                         @id @default(cuid())
  image_id        String?
  image_filesize  Int?
  image_width     Int?
  image_height    Int?
  image_extension String?
  imagePath       String                         @default("")
  altText         String                         @default("")
  metadata        Json?
  todoLinks       RetainedStarterTodoImageLink[]

  @@map("TodoImage")
}

model RetainedStarterTodoImageLink {
  todoId  String                   @map("A")
  imageId String                   @map("B")
  todo    RetainedStarterTodo      @relation(fields: [todoId], references: [id], onDelete: Cascade, onUpdate: Cascade)
  image   RetainedStarterTodoImage @relation(fields: [imageId], references: [id], onDelete: Cascade, onUpdate: Cascade)

  @@id([todoId, imageId], map: "_Todo_todoImages_AB_pkey")
  @@index([imageId], map: "_Todo_todoImages_B_index")
  @@map("_Todo_todoImages")
}
`;
  }
});

// features/keystone/mcp-oauth/session.ts
async function resolveMcpAccessToken(context, token, listKey = "User") {
  try {
    const sudo = context.sudo();
    const record = await sudo.db.OAuthToken.findOne({ where: { token: digestToken(token) } });
    if (!record || record.tokenType !== "access_token" || record.isRevoked !== "false" || !record.userId || !record.expiresAt || new Date(record.expiresAt).getTime() <= Date.now()) {
      return void 0;
    }
    const app = await sudo.db.OAuthApp.findOne({ where: { clientId: record.clientId } });
    if (!app || app.status !== "active") return void 0;
    const mcp = {
      clientId: record.clientId,
      scopes: storedScopes(record.scopes),
      tokenId: String(record.id)
    };
    return { itemId: String(record.userId), listKey, mcp };
  } catch {
    return void 0;
  }
}
function withMcpBearerSessions(strategy, listKey = "User") {
  return {
    ...strategy,
    async get({ context }) {
      const token = bearerToken(context?.req?.headers?.authorization);
      if (isMcpAccessToken(token)) return resolveMcpAccessToken(context, token, listKey);
      return strategy.get({ context });
    }
  };
}
var init_session = __esm({
  "features/keystone/mcp-oauth/session.ts"() {
    "use strict";
    init_core();
  }
});

// features/keystone/index.ts
function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
var import_auth4, import_core12, import_config, import_session, databaseURL, sessionSecret, sessionConfig, cookieSession, baseSession, sessionStrategy, withAuth, keystone_default;
var init_keystone = __esm({
  "features/keystone/index.ts"() {
    "use strict";
    import_auth4 = require("@keystone-6/auth");
    import_core12 = require("@keystone-6/core");
    import_config = require("dotenv/config");
    init_models();
    init_ui_create_access();
    import_session = require("@keystone-6/core/session");
    init_mutations();
    init_prisma_contract();
    init_tenant_scope();
    init_identity_bootstrap();
    init_database_url();
    init_session();
    init_core();
    databaseURL = process.env.DATABASE_URL;
    if (!databaseURL) throw new Error("DATABASE_URL is required");
    sessionSecret = requiredEnv("SESSION_SECRET");
    if (sessionSecret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters long");
    sessionConfig = {
      maxAge: 60 * 60 * 24 * 30,
      secret: sessionSecret
    };
    cookieSession = (0, import_session.statelessSessions)(sessionConfig);
    baseSession = withMcpBearerSessions(cookieSession);
    sessionStrategy = {
      ...baseSession,
      async start(args) {
        return baseSession.start({ ...args, data: { ...args.data, issuedAt: Date.now() } });
      },
      async get(args) {
        const session = await baseSession.get(args);
        if (!session?.itemId) return session;
        const user = await bootstrapOperatorIdentity(args.context.prisma, String(session.itemId));
        if (!user) return void 0;
        const resetAt = user.passwordResetRedeemedAt ? new Date(user.passwordResetRedeemedAt).getTime() : 0;
        if (!session.mcp && resetAt && !(Number(session.issuedAt) > resetAt)) return void 0;
        return session;
      }
    };
    ({ withAuth } = (0, import_auth4.createAuth)({
      listKey: "User",
      identityField: "email",
      secretField: "password",
      sessionData: `
    name
    email
    tenant { id }
    role {
      id
      name
      canSeeOtherPeople
      canEditOtherPeople
      canManagePeople
      canManageRoles
      canAccessDashboard
      canManageSportsbook
      canTrade
      canManageRisk
      canManageCompliance
      canManageAml
      canManageMarketing
      canReadOperations
      canManageFinance
      canManageIntegrations
      canApproveSensitiveActions
      canReadAudit
    }
  `
    }));
    keystone_default = withAuth(
      (0, import_core12.config)({
        db: {
          provider: "postgresql",
          url: pooledDatabaseUrl(databaseURL, "web"),
          extendPrismaSchema: extendSportsbookPrismaSchema,
          extendPrismaClient: (client2) => tenantScopedPrisma(client2)
        },
        lists: withItemViewAwareUi(withDeleteAwareUi(withCreateAwareUi(models))),
        ui: {
          isAccessAllowed: ({ session }) => session?.data.role?.canAccessDashboard ?? false
        },
        session: sessionStrategy,
        graphql: {
          extendGraphqlSchema
        }
      })
    );
  }
});

// keystone.ts
var keystone_exports = {};
__export(keystone_exports, {
  default: () => keystone_default2
});
module.exports = __toCommonJS(keystone_exports);
init_keystone();
var keystone_default2 = keystone_default;
//# sourceMappingURL=config.js.map
