/** Supabase Auth errors in plain Korean. Unknown errors get a generic line, never raw English. */
export function authProblem(error: unknown) {
  const e = (error ?? {}) as { code?: string; status?: number; message?: string; name?: string };
  const code = e.code ?? '';
  const message = e.message ?? '';
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(message))
    return '이미 가입된 이메일이에요. 로그인해 주세요.';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) return '이메일 또는 비밀번호가 맞지 않아요.';
  if (code === 'email_not_confirmed' || /not confirmed/i.test(message)) return '이메일 확인을 먼저 마쳐 주세요. 받은 편지함과 스팸함을 확인하세요.';
  if (code === 'weak_password' || /password should be/i.test(message)) return '비밀번호가 너무 짧거나 쉬워요. 8자 이상으로 정해 주세요.';
  if (code === 'validation_failed' || /invalid.*email|unable to validate email/i.test(message)) return '이메일 주소 형식을 확인해 주세요.';
  if (code.startsWith('over_') || e.status === 429 || /rate limit/i.test(message)) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
  if (code === 'signup_disabled') return '지금은 새 가입을 받지 않아요.';
  if (e.name === 'AuthRetryableFetchError' || e.status === 0 || /fetch|network/i.test(message))
    return '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.';
  return '요청을 처리하지 못했어요. 입력 내용과 연결을 확인하고 다시 시도해 주세요.';
}
