// QR codes as SVG markup (rendered with react-native-svg on phones and the web). No React, so tests load it.
import qrcode from 'qrcode-generator';

export function qrSvg(text: string, size = 220, ink = '#25332E') {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 2;
  const total = n + quiet * 2;
  let path = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c + quiet} ${r + quiet}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges">`
    + `<rect width="${total}" height="${total}" fill="#FFFFFF"/><path d="${path}" fill="${ink}"/></svg>`;
}
