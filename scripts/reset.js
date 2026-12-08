const bcrypt = require("bcryptjs");
const db = require("../src/config/db");

async function reset() {
  try {
    const hash = await bcrypt.hash("Admin@123", 10);
    await db.query("UPDATE users SET password_hash = $1 WHERE email = $2", [hash, "admin@placement.edu"]);
    console.log("Admin password updated successfully");
  } catch (err) {
    console.error("Update failed:", err.message);
  } finally {
    process.exit(0);
  }
}
reset();
