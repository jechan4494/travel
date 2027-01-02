/** Supabase Auth errors in plain Korean. Unknown errors get a generic line, never raw English. */
export function authProblem(error: unknown) {
  const e = (error ?? {}) as { code?: string; status?: number; message?: string; name?: string };
  const code = e.code ?? '';
  const message = e.message ?? '';
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(message))
    return '이미 가입된 이메일이에요. 로그인해 주세요.';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) return '이메일 또는 비밀번호가 맞지 않아요.';
  if (code === 'email_not_confirmed' || /not confirmed/i.test(message)) return '이메일 확인을 먼저 마쳐 주세요. 받은 편지함과 스팸함을 확인하세요.';
  // Before the weak one: its message also begins "password should be".
  if (code === 'same_password') return '지금 쓰는 비밀번호와 같아요. 다른 비밀번호로 정해 주세요.';
  if (code === 'weak_password' || /password should be/i.test(message)) return '비밀번호가 너무 짧거나 쉬워요. 8자 이상으로 정해 주세요.';
  if (code === 'validation_failed' || /invalid.*email|unable to validate email/i.test(message)) return '이메일 주소 형식을 확인해 주세요.';
  if (code.startsWith('over_') || e.status === 429 || /rate limit/i.test(message)) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
  if (code === 'access_denied') return '카카오 로그인을 취소했어요.';
  if (code === 'otp_expired') return '링크가 만료됐거나 이미 사용됐어요. 메일을 다시 받아 주세요.';
  if (code === 'email_address_not_authorized') return '지금은 이 주소로 메일을 보낼 수 없어요. 앱 관리자에게 알려 주세요.';
  if (code === 'identity_already_exists') return '이 카카오 계정은 다른 여행 계정에 이미 연결되어 있어요.';
  if (code === 'manual_linking_disabled' || code === 'provider_disabled') return '지금은 카카오를 연결할 수 없어요. 앱 관리자에게 알려 주세요.';
  if (code === 'unknown' || code === 'server_error' || code === 'unexpected_failure') return '로그인을 마치지 못했어요. 잠시 후 다시 시도해 주세요.';
  if (code === 'session_not_found' || e.name === 'AuthSessionMissingError') return '로그인이 풀렸어요. 메일을 다시 받아 주세요.';
  if (code === 'signup_disabled') return '지금은 새 가입을 받지 않아요.';
  if (e.name === 'AuthRetryableFetchError' || e.status === 0 || /fetch|network/i.test(message))
    return '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.';
  return '요청을 처리하지 못했어요. 입력 내용과 연결을 확인하고 다시 시도해 주세요.';
}
