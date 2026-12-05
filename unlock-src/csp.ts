// The unlock page may connect to Dodo's licence API and nothing else. The test host exists only in test builds.
export type DodoEnv = 'live' | 'test';

export const DODO_HOST: Record<DodoEnv, string> = {
  live: 'https://live.dodopayments.com',
  test: 'https://test.dodopayments.com',
};

export function unlockCsp(env: DodoEnv): string {
  const connect = env === 'live' ? DODO_HOST.live : `${DODO_HOST.live} ${DODO_HOST.test}`;
  return `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src ${connect}; img-src 'self'; base-uri 'none'; form-action 'none'`;
}
