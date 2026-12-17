import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { hashPassword } from "../src/lib/auth";
import { createDeveloperAccount, hasAnyDeveloperAccount } from "../src/lib/config-vault";
import { passwordPolicySchema } from "../src/lib/validation";

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function main() {
  console.log("=== Developer Account Bootstrap ===");

  if (hasAnyDeveloperAccount() && !process.argv.includes("--force")) {
    console.log(
      "A developer account already exists. Pass --force to add another developer account."
    );
    process.exit(0);
  }

  let username = getArg("--username");
  let fullName = getArg("--name");
  let email = getArg("--email");
  let password = getArg("--password");

  if (!username || !fullName || !password) {
    const rl = readline.createInterface({ input, output });
    try {
      if (!username) username = (await rl.question("Developer Username: ")).trim();
      if (!fullName) fullName = (await rl.question("Full Name: ")).trim();
      if (!email) email = (await rl.question("Email (optional): ")).trim();
      if (!password) {
        password = (
          await rl.question("Password (min 8 chars, letters + numbers): ")
        ).trim();
      }
    } finally {
      rl.close();
    }
  }

  if (!username || username.length < 3) {
    throw new Error("Username must be at least 3 characters.");
  }
  if (!fullName || fullName.length < 2) {
    throw new Error("Full name is required.");
  }

  passwordPolicySchema.parse(password);
  const passwordHash = await hashPassword(password!);

  const dev = createDeveloperAccount({
    username,
    fullName,
    email: email || null,
    passwordHash,
  });

  console.log(`Developer account created: ${dev.username} (${dev.id})`);
  console.log("You can now sign in at /developer/login");
}

main().catch((err) => {
  console.error("Bootstrap failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
