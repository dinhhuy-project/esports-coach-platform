import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const template = await readFile(new URL("../.env.example", import.meta.url), "utf8");
const env = template
  .replaceAll("<dev-password>", randomBytes(32).toString("hex"))
  .replaceAll("<test-password>", randomBytes(32).toString("hex"));

try {
  await writeFile(new URL("../.env", import.meta.url), env, { flag: "wx", mode: 0o600 });
  console.log("Đã tạo .env cho môi trường cục bộ.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log("Đã có .env. Tiếp tục dùng cấu hình hiện tại.");
}
