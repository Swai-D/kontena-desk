"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { inputClass } from "@/components/ui/FormFields";
import { AI_ROLES, DEFAULT_SYSTEM_PROMPT, PROVIDERS, PROVIDER_IDS, type AiSettingsData, type ProviderId } from "@/lib/ai/providers";
import { roleLabels } from "@/lib/auth/permissions";
import { removeAiKey, saveAi } from "./actions";

const label = "text-sm font-semibold text-gray-900 mb-1 block";
const hint = "text-[11px] text-default mt-1 mb-0";

export function AiSettingsForm({ settings, last4, secretReady }: { settings: AiSettingsData; last4: Partial<Record<ProviderId, string>>; secretReady: boolean }) {
  const [provider, setProvider] = useState<ProviderId>(settings.provider);
  const [models, setModels] = useState<string[]>([]);
  const [modelMsg, setModelMsg] = useState("");
  const [prompt, setPrompt] = useState(settings.systemPrompt);
  const p = PROVIDERS[provider];
  const saved = last4[provider];

  async function refreshModels() {
    setModelMsg("Asking the provider…");
    try {
      const r = await (await fetch(`/api/ai/models?provider=${provider}`)).json();
      if (r.ok) { setModels(r.models); setModelMsg(`${r.models.length} models found. Start typing in the model box to pick one.`); }
      else setModelMsg(r.error);
    } catch { setModelMsg("Could not get the list. Try again."); }
  }

  return (
    <>
      <form action={saveAi} className="bg-white border border-border-color rounded-md p-4 grid gap-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="provider" className={label}>Provider</label>
            <select id="provider" name="provider" value={provider} onChange={(e) => { setProvider(e.target.value as ProviderId); setModels([]); setModelMsg(""); }} className={inputClass}>
              {PROVIDER_IDS.map((id) => <option key={id} value={id}>{PROVIDERS[id].label}{last4[id] ? " ✓" : ""}</option>)}
            </select>
            <p className={hint}>✓ means a key is already saved for that provider.</p>
          </div>
          <div>
            <label htmlFor="model" className={label}>Model</label>
            <input id="model" name="model" key={provider} list="ai-models" defaultValue={settings.models[provider] ?? p.defaultModel} placeholder={p.defaultModel || "model name"} className={inputClass} autoComplete="off" />
            <datalist id="ai-models">{[...new Set([...models, ...p.models])].map((m) => <option key={m} value={m} />)}</datalist>
            <p className={hint}>
              <button type="button" onClick={refreshModels} disabled={!saved} className="text-primary underline disabled:opacity-50 disabled:no-underline">Refresh models</button>
              {" "}{modelMsg || (saved ? "Gets the list from the provider using the saved key." : "Save a key first to get the provider's list.")}
            </p>
          </div>
        </div>

        {provider === "custom" ? (
          <div>
            <label htmlFor="customBaseUrl" className={label}>Endpoint address</label>
            <input id="customBaseUrl" name="customBaseUrl" defaultValue={settings.customBaseUrl} placeholder="https://your-server.example.com/v1" className={inputClass} />
            <p className={hint}>Any service that speaks the OpenAI chat format. Must start with https://</p>
          </div>
        ) : <input type="hidden" name="customBaseUrl" value={settings.customBaseUrl} />}

        <div>
          <label htmlFor="apiKey" className={label}>API key</label>
          <input id="apiKey" name="apiKey" type="password" autoComplete="off" placeholder={saved ? `Saved key ending in ${saved} — leave empty to keep it` : "Paste the key here"} className={inputClass} />
          <p className={hint}>
            {p.keyUrl ? <>Get a key at {p.keyUrl}. </> : null}
            The key is stored encrypted and is never shown again; only its last 4 characters are.
          </p>
          {!secretReady ? <p className="text-[12px] text-danger mt-1 mb-0">The server has no AI_KEY_SECRET yet, so keys cannot be saved. See the guide below.</p> : null}
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div><label htmlFor="language" className={label}>Answer language</label><input id="language" name="language" defaultValue={settings.language} className={inputClass} /><p className={hint}>The assistant also follows the language people write in.</p></div>
          <div><label htmlFor="temperature" className={label}>Creativity (0–2)</label><input id="temperature" name="temperature" defaultValue={settings.temperature} inputMode="decimal" className={inputClass} /><p className={hint}>Low (0.2–0.4) is best for business figures.</p></div>
          <div><label htmlFor="maxTokens" className={label}>Longest answer (tokens)</label><input id="maxTokens" name="maxTokens" defaultValue={settings.maxTokens} inputMode="numeric" className={inputClass} /></div>
          <div><label htmlFor="timeoutSeconds" className={label}>Time limit (seconds)</label><input id="timeoutSeconds" name="timeoutSeconds" defaultValue={settings.timeoutSeconds} inputMode="numeric" className={inputClass} /></div>
          <div><label htmlFor="dailyLimit" className={label}>Daily limit (whole company)</label><input id="dailyLimit" name="dailyLimit" defaultValue={settings.dailyLimit} inputMode="numeric" className={inputClass} /></div>
          <div><label htmlFor="hourlyPerUser" className={label}>Hourly limit per person</label><input id="hourlyPerUser" name="hourlyPerUser" defaultValue={settings.hourlyPerUser} inputMode="numeric" className={inputClass} /></div>
        </div>

        <fieldset>
          <legend className={label}>Who can use the assistant</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {AI_ROLES.map((r) => (
              <label key={r} className="text-sm flex items-center gap-2">
                <input type="checkbox" name={`role_${r}`} defaultChecked={settings.roles.includes(r)} disabled={r === "OWNER"} />
                {roleLabels[r]}
                {r === "OWNER" ? <input type="hidden" name="role_OWNER" value="on" /> : null}
              </label>
            ))}
          </div>
          <p className={hint}>Each person only gets answers from data their own role is allowed to see. Drivers cannot use the assistant.</p>
        </fieldset>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="systemPrompt" className={label}>Instructions for the assistant</label>
            <button type="button" onClick={() => setPrompt(DEFAULT_SYSTEM_PROMPT)} className="text-xs text-primary underline">Reset to the recommended instructions</button>
          </div>
          <textarea id="systemPrompt" name="systemPrompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={12} className={inputClass + " font-mono text-[12px]"} />
          <p className={hint}>Tells the assistant how to behave. The recommended text works well; change it only if you know why.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="submit" name="intent" value="save" className="px-4 py-2 text-sm font-semibold rounded-md bg-primary text-white">Save</button>
          <button type="submit" name="intent" value="test" className="px-4 py-2 text-sm font-semibold rounded-md border border-border-color text-title">Save and test the connection</button>
        </div>
      </form>

      {saved ? (
        <form action={removeAiKey} className="mt-3">
          <input type="hidden" name="provider" value={provider} />
          <ConfirmButton title="Remove the saved key?" message={`The assistant will stop working with ${p.label} until you paste a key again.`} className="text-sm text-danger underline">
            Remove the saved key for {p.label}
          </ConfirmButton>
        </form>
      ) : null}
    </>
  );
}
