"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requireCapability } from "@/lib/auth/session";
import {
  importDefinition,
  isImportType,
  MAX_IMPORT_BYTES,
  type ImportPreview,
  type ImportType,
} from "@/lib/import-catalog";
import { commitCsvImport, previewCsvImport } from "@/lib/import-data";

export type ImportActionState = {
  error?: string;
  ok?: string;
  type?: ImportType;
  preview?: ImportPreview;
  /** Exact CSV text for the preview above, used by the "Import" button. */
  csv?: string;
};

export async function runImport(_prev: ImportActionState, formData: FormData): Promise<ImportActionState> {
  const me = await requireCapability("import:edit");
  const typeRaw = String(formData.get("type") ?? "");
  if (!isImportType(typeRaw)) return { error: "Pick what you want to import." };
  const type = typeRaw;
  const mode = String(formData.get("mode") ?? "preview");

  if (mode === "commit") {
    const csv = String(formData.get("csv") ?? "");
    if (!csv.trim()) return { error: "Preview your file again before importing.", type };
    try {
      const result = await commitCsvImport(type, csv);
      if (result.imported === 0) {
        return {
          error: `No rows were imported. ${result.skipped} row${result.skipped === 1 ? " has an error" : "s have errors"}; fix them and preview again.`,
          type,
        };
      }
      const def = importDefinition(type);
      const label = def.label.toLowerCase();
      const skippedNote = result.skipped > 0
        ? ` ${result.skipped} row${result.skipped === 1 ? " was" : "s were"} skipped because of errors.`
        : "";
      const message = `Imported ${result.imported} ${label} row${result.imported === 1 ? "" : "s"}.${skippedNote}`;
      await audit(
        me,
        `import.${type}`,
        "Import",
        null,
        `Imported ${result.imported} ${label} row${result.imported === 1 ? "" : "s"} from CSV${result.skipped > 0 ? ` (${result.skipped} skipped)` : ""}`,
      );
      revalidatePath(def.listHref);
      revalidatePath("/settings/import");
      return { ok: message.trim(), type };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Could not import the file. Please try again.", type };
    }
  }

  let csv = "";
  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_IMPORT_BYTES) {
      return { error: "The file is larger than 1 MB. Split it into smaller files.", type };
    }
    csv = await file.text();
  } else {
    csv = String(formData.get("pasted") ?? "");
  }
  if (!csv.trim()) return { error: "Choose a CSV file or paste CSV text to preview.", type };

  const preview = await previewCsvImport(type, csv);
  if (preview.fatal) return { error: preview.fatal, type, preview };
  return { type, preview, csv };
}
