const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const axios = require("axios");

const {
  FLAGSMITH_API_URL,
  FLAGSMITH_ADMIN_TOKEN,
  FLAGSMITH_ENVIRONMENT_KEY,
  FLAGSMITH_ADMIN_AUTH_SCHEME = "Api-Key",
} = process.env;

for (const name of [
  "FLAGSMITH_API_URL",
  "FLAGSMITH_ADMIN_TOKEN",
  "FLAGSMITH_ENVIRONMENT_KEY",
]) {
  if (!process.env[name]) {
    console.error(`Missing ${name}. Set it in backend/.env or in the shell.`);
    process.exit(1);
  }
}

const BATCH_SIZE = Number(process.env.BATCH_SIZE) || 100;

const apiClient = axios.create({
  baseURL: `${FLAGSMITH_API_URL.replace(/\/$/, "")}/api/v1`,
  headers: {
    Authorization: `${FLAGSMITH_ADMIN_AUTH_SCHEME} ${FLAGSMITH_ADMIN_TOKEN}`,
    "Content-Type": "application/json",
  },
  maxBodyLength: Infinity,
});

async function getIdentities() {
  try {
    const { data } = await apiClient.get(
      `/environments/${FLAGSMITH_ENVIRONMENT_KEY}/identities/`,
      { params: { page_size: BATCH_SIZE } },
    );
    return data.results || [];
  } catch (error) {
    console.error(
      "Error fetching identities:",
      error.response?.data || error.message,
    );
    return null;
  }
}

async function deleteIdentity(id, identifier) {
  try {
    await apiClient.delete(
      `/environments/${FLAGSMITH_ENVIRONMENT_KEY}/identities/${id}/`,
    );
    console.log(`Deleted identity: ${identifier}`);
    return true;
  } catch (error) {
    console.error(
      `Error deleting identity ${identifier}:`,
      error.response?.data || error.message,
    );
    return false;
  }
}

async function removeAllIdentities() {
  console.log("Fetching identities...");
  const identities = await getIdentities();
  if (!identities) return;

  if (!identities.length) {
    console.log("All identities removed.");
    return;
  }

  console.log(`Size: ${identities.length}`);
  const deleted = (
    await Promise.all(
      identities.map(({ id, identifier }) => deleteIdentity(id, identifier)),
    )
  ).filter(Boolean).length;

  // Stop if nothing was deleted, or the same list would loop forever.
  if (!deleted) {
    console.error("Nothing was deleted. Stopping to avoid an endless loop.");
    return;
  }

  return removeAllIdentities();
}

removeAllIdentities().catch(console.error);
