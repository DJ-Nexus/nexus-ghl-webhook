/**
 * NEXUS AI - Instantly.ai -> GoHighLevel Webhook Bridge
 * 
 * This Node.js script acts as the bridge between your cold email outreach (Instantly)
 * and your warm lead CRM tracker (GoHighLevel).
 * 
 * USE CASE:
 * 1. A plumber replies "Yes, I'm interested" to your cold email via Instantly.ai.
 * 2. Instantly.ai automatically fires a webhook payload to this script.
 * 3. This script catches the lead, formats the data perfectly, and pushes them 
 *    directly into your GoHighLevel Pipeline so you can close the deal.
 * 
 * Cost to run: Free (Deployable on Render.com or Vercel).
 */

const express = require('express');
const axios = require('axios');
const app = express();

app.use(express.json());

// ==========================================
// CONFIGURATION (Set these in your hosting environment variables)
// ==========================================
const GHL_API_KEY = process.env.GHL_API_KEY || "pit-654bfe49-f0a4-49a6-9cc9-102589775235";
const PIPELINE_ID = process.env.PIPELINE_ID || "your_ghl_pipeline_id";
const STAGE_ID = process.env.STAGE_ID || "your_ghl_stage_id"; // e.g. "Interested / Warm Replied"
const INSTANTLY_SECRET = process.env.INSTANTLY_SECRET || "nexus_auth_secret_123";

// ==========================================
// THE WEBHOOK LISTENER
// ==========================================
app.post('/instantly-reply', async (req, res) => {
    
    // Basic security: Ensure it's actually Instantly sending this
    const authHeader = req.headers['authorization'];
    if (authHeader !== `Bearer ${INSTANTLY_SECRET}`) {
        return res.status(401).send("Unauthorized");
    }

    // Parse the payload from Instantly.ai
    const leadData = req.body;
    
    /* 
     * Instantly Payload typically looks like this:
     * {
     *    "campaignName": "Midwest Push",
     *    "leadEmail": "dave@davesplumbing.com",
     *    "leadFirstName": "Dave",
     *    "leadLastName": "Smith",
     *    "replyText": "Yes, send me some info.",
     *    "status": "Interested"
     * }
     */

    console.log(`[+] New Reply Caught from ${leadData.leadEmail} - Status: ${leadData.status}`);

    // We only want to push them to GHL if they are categorized as a positive reply
    if (leadData.status && leadData.status.toLowerCase() !== "interested") {
        console.log(`[-] Lead wasn't marked as interested. Skipping GHL sync.`);
        return res.status(200).send("Ignored non-interested lead.");
    }

    try {
        // Step 1: Create or Update the Contact in GoHighLevel
        const contactResponse = await axios.post(
            'https://rest.gohighlevel.com/v1/contacts/',
            {
                email: leadData.leadEmail,
                firstName: leadData.leadFirstName,
                lastName: leadData.leadLastName,
                tags: ["cold-outreach-reply", "instantly-ai", leadData.campaignName],
                customField: {
                    "last_reply": leadData.replyText
                }
            },
            {
                headers: {
                    'Authorization': `Bearer ${GHL_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        const contactId = contactResponse.data.contact.id;

        // Step 2: Push them into the GHL Pipeline (Opportunity)
        await axios.post(
            'https://rest.gohighlevel.com/v1/pipelines/' + PIPELINE_ID + '/opportunities/',
            {
                contactId: contactId,
                title: `${leadData.leadFirstName} ${leadData.leadLastName} - Cold Reply`,
                stageId: STAGE_ID,
                status: "open",
                monetaryValue: 2000 // The Setup Fee Value
            },
            {
                headers: {
                    'Authorization': `Bearer ${GHL_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        console.log(`[+] Successfully bridged ${leadData.leadEmail} into GoHighLevel!`);
        res.status(200).json({ status: "success", message: "Bridged to GHL pipeline." });

    } catch (error) {
        console.error("[-] Error syncing to GHL:", error.response ? error.response.data : error.message);
        res.status(500).send("Failed to sync with CRM.");
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Nexus AI Lead Bridge listening on port ${PORT}`);
});
