/** Whether the last letter closes with a consonant; null when it cannot be told (Latin, digits). */
function closed(name: string) {
  const code = name.trim().charCodeAt(name.trim().length - 1);
  return code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 > 0 : null;
}
/** 이/가 after a name: "봄이", "하루가"; unknown endings (Latin, digits) keep both forms. */
export function iga(name: string) {
  const end = closed(name);
  return name + (end === null ? '이(가)' : end ? '이' : '가');
}
/** 이에요/예요 after a name: "도톤보리예요", "오사카성이에요". */
export const yeyo = (name: string) => name + (closed(name) ? '이에요' : '예요');
