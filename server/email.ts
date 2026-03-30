// AgentMail integration — email sending helper
import { AgentMailClient } from 'agentmail';

let connectionSettings: any;

async function getCredentials() {
  if (process.env.AGENTMAIL_API_KEY) {
    return { apiKey: process.env.AGENTMAIL_API_KEY };
  }

  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? 'repl ' + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
    ? 'depl ' + process.env.WEB_REPL_RENEWAL
    : null;

  if (!xReplitToken) {
    throw new Error('X-Replit-Token not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=agentmail',
    {
      headers: {
        'Accept': 'application/json',
        'X-Replit-Token': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || !connectionSettings.settings.api_key) {
    throw new Error('AgentMail not connected');
  }
  return { apiKey: connectionSettings.settings.api_key };
}

// WARNING: Never cache this client.
async function getUncachableAgentMailClient() {
  const { apiKey } = await getCredentials();
  return new AgentMailClient({
    baseUrl: "https://api.agentmail.to",
    apiKey: apiKey
  });
}

let cachedInboxId: string | null = null;

async function getOrCreateInbox(): Promise<string> {
  if (cachedInboxId) return cachedInboxId;

  const client = await getUncachableAgentMailClient();
  const inboxName = "heavenscabins-maintenance";

  try {
    const inbox = await client.inboxes.create({
      username: inboxName,
      displayName: "Heaven's Cabins Maintenance",
      clientId: "heavenscabins-maint-inbox",
    });
    cachedInboxId = inbox.inboxId;
    console.log(`Created AgentMail inbox: ${inboxName}@agentmail.to (${cachedInboxId})`);
    return cachedInboxId!;
  } catch (err: any) {
    if (err?.message?.includes("already exists") || err?.status === 409) {
      const inboxes = await client.inboxes.list();
      const existing = (inboxes as any).inboxes?.find((i: any) => i.username === inboxName || i.clientId === "heavenscabins-maint-inbox");
      if (existing) {
        cachedInboxId = existing.inboxId;
        try {
          await client.inboxes.update(cachedInboxId!, { displayName: "Heaven's Cabins Maintenance" });
          console.log(`Updated AgentMail inbox display name to "Heaven's Cabins Maintenance"`);
        } catch (updateErr: any) {
          console.error("Failed to update inbox display name:", updateErr?.message || updateErr);
        }
        console.log(`Using existing AgentMail inbox: ${cachedInboxId}`);
        return cachedInboxId!;
      }
    }
    throw err;
  }
}

export async function sendEmail(to: string | string[], subject: string, body: string): Promise<boolean> {
  try {
    const client = await getUncachableAgentMailClient();
    const inboxId = await getOrCreateInbox();
    const recipients = Array.isArray(to) ? to : [to];

    for (const recipient of recipients) {
      await client.inboxes.messages.send(inboxId, {
        to: recipient,
        subject,
        text: body,
      });
    }
    console.log(`Email sent to ${recipients.join(", ")}: ${subject}`);
    return true;
  } catch (err: any) {
    console.error("Failed to send email:", err?.message || err);
    return false;
  }
}

export async function testEmailConnection(): Promise<{ success: boolean; inbox?: string; error?: string }> {
  try {
    const inboxId = await getOrCreateInbox();
    return { success: true, inbox: inboxId };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unknown error" };
  }
}

