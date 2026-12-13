import type { NextRequest } from "next/server";
import QRCode from "qrcode";

function caption(text: string, y: number) {
  const size = Math.min(17, 510 / text.length);
  const label = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<text x="200" y="${y}" font-family="monospace" font-size="${size}">${label}</text>`;
}

function tableCard(qr: string, event: string, host: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="4in" height="6in" viewBox="0 0 400 600" fill="#191915" text-anchor="middle">
    <rect width="400" height="600" fill="#fff8e9"/>
    <rect x="10" y="10" width="380" height="580" fill="none" stroke="#191915" stroke-width="2"/>
    ${caption(event, 48)}
    <path d="M30 68h150m40 0h150M30 531h340" stroke="#191915"/>
    <circle cx="200" cy="68" r="10" fill="#ed4526"/>
    <text x="200" y="132" font-family="Georgia, serif" font-size="47" letter-spacing="-2">Through <tspan font-style="italic">your</tspan> eyes.</text>
    <g transform="translate(60 154)">${qr}</g>
    <g font-family="Arial, sans-serif" font-size="19">
      <text x="200" y="474" font-weight="bold">Scan with your phone’s camera.</text>
      <text x="200" y="502">Take a photo. No app needed.</text>
    </g>
    ${caption(host, 565)}
  </svg>`;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const url = params.get("url");
  const event = params.get("card");
  if (!url || url.length > 512 || !/^https?:\/\//i.test(url) || !URL.canParse(url)) {
    return Response.json({ error: "A valid guest URL is required." }, { status: 400 });
  }
  if (event && (event.length > 80 || /\p{Cc}/u.test(event))) {
    return Response.json({ error: "Invalid event name." }, { status: 400 });
  }

  const qr = await QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "Q",
    margin: 4,
    width: event ? 280 : 1024,
  });

  return new Response(event ? tableCard(qr, event, new URL(url).host) : qr, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
