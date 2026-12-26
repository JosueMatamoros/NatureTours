// Cloudflare R2 (fotos del tour). Privado: se sube y se ve con links firmados
// que vencen. Variables: R2_ACCOUNT_ID (o el link S3 completo), R2_ACCESS_KEY_ID,
// R2_SECRET_ACCESS_KEY, R2_BUCKET.
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client = null;
const accountId = () => (String(process.env.R2_ACCOUNT_ID || "").match(/[0-9a-f]{32}/i) || [""])[0];
export const r2Ready = () => !!(accountId() && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);
const s3 = () => (client ||= new S3Client({
  region: "auto",
  endpoint: `https://${accountId()}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
}));
const Bucket = () => process.env.R2_BUCKET;

// Link para subir directo desde el navegador (PUT), vence en 15 min.
export const uploadUrl = (Key, contentType = "image/jpeg") =>
  getSignedUrl(s3(), new PutObjectCommand({ Bucket: Bucket(), Key, ContentType: contentType }), { expiresIn: 900 });

// Link para ver/descargar, vence en 6 h. download = nombre de archivo para "Guardar".
export const viewUrl = (Key, download) =>
  getSignedUrl(s3(), new GetObjectCommand({
    Bucket: Bucket(), Key,
    ...(download ? { ResponseContentDisposition: `attachment; filename="${download}"` } : {}),
  }), { expiresIn: 6 * 3600 });

// Subir desde el servidor (fotos que manda el iPhone del negocio).
export const putObject = (Key, Body, contentType = "image/jpeg") =>
  s3().send(new PutObjectCommand({ Bucket: Bucket(), Key, Body, ContentType: contentType }));

export const removeObject = (Key) => s3().send(new DeleteObjectCommand({ Bucket: Bucket(), Key }));
export const objectSize = async (Key) => (await s3().send(new HeadObjectCommand({ Bucket: Bucket(), Key }))).ContentLength || 0;
