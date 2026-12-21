/** 이/가 after a name: "봄이", "하루가"; unknown endings (Latin, digits) keep both forms. */
export function iga(name: string) {
  const code = name.trim().charCodeAt(name.trim().length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) return name + ((code - 0xac00) % 28 ? '이' : '가');
  return name + '이(가)';
}
