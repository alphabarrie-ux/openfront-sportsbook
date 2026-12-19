/**
 * UK safer-gambling support details shown to customers. Keep in one place and re-check before launch.
 * Checked 19 Dec 2026: the National Gambling Helpline (run by GamCare) is free and open 24/7 on 0808 8020 133.
 * BeGambleAware is deliberately not used: GambleAware closed on 31 March 2026 and its site is only kept up temporarily.
 */
export const UK_MINIMUM_AGE = 18
export const HELPLINE_NAME = 'National Gambling Helpline'
export const HELPLINE_NUMBER = '0808 8020 133'
export const HELPLINE_TEL = 'tel:+448088020133'
export const HELPLINE_URL = 'https://www.gamcare.org.uk/'
export const GAMSTOP_URL = 'https://www.gamstop.co.uk/'
export const GAMBLERS_ANONYMOUS_URL = 'https://www.gamblersanonymous.org.uk/'

/** "18+. Gambling problem? Call the National Gambling Helpline free on 0808 8020 133." */
export const ageLine = (minimumAge?: number) =>
  `${minimumAge && minimumAge > UK_MINIMUM_AGE ? minimumAge : UK_MINIMUM_AGE}+. Gambling problem? Call the ${HELPLINE_NAME} free on ${HELPLINE_NUMBER}.`
