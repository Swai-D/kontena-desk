"use client";

import { useActionState, useState } from "react";
import { runImport, type ImportActionState } from "@/app/(app)/settings/import/actions";
import { inputClass } from "@/components/ui/FormFields";
import { importDefinition, MAX_IMPORT_ROWS, type ImportType } from "@/lib/import-catalog";

const card = "bg-white border border-border-color rounded-md p-4";
const th = "text-left py-2 px-2 font-semibold text-gray-900 whitespace-nowrap";

export function ImportForm({ type }: { type: ImportType }) {
  const def = importDefinition(type);
  const [state, formAction, pending] = useActionState<ImportActionState, FormData>(runImport, {});
  const [pasted, setPasted] = useState("");
  // Any edit after a preview hides the old preview, so an old file can never be imported by mistake.
  const [dirty, setDirty] = useState(false);

  const submit = (formData: FormData) => {
    setDirty(false);
    return formAction(formData);
  };

  const preview = !dirty && state.preview && !state.preview.fatal ? state.preview : null;
  const placeholder = `${def.columns.map((col) => col.label).join(",")}\n${def.example.join(",")}`;

  return (
    <div className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-lg text-title mb-1">Upload {def.label.toLowerCase()}</h2>
          <p className="text-xs text-default mb-0">
            Use the template headers, or common variations such as &quot;Name&quot;. Up to {MAX_IMPORT_ROWS} rows and 1 MB per file.
            You will see a preview before anything is saved.
          </p>
        </div>
        <a
          href={`/settings/import/template?type=${type}`}
          className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 hover:bg-light"
        >
          <i className="ph ph-download-simple" aria-hidden="true" />
          Download template
        </a>
      </div>

      <form action={submit}>
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="csv" value={state.csv ?? ""} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`import-file-${type}`} className="text-sm font-semibold text-gray-900 mb-1 block">
              CSV file
            </label>
            <input
              id={`import-file-${type}`}
              name="file"
              type="file"
              accept=".csv,text/csv"
              className="block w-full text-sm border border-border-color rounded-md bg-white px-3 py-2"
              onChange={() => setDirty(true)}
            />
            <p className="text-[11px] text-default mt-1 mb-0">Choose a .csv file exported from a spreadsheet.</p>
          </div>
          <div>
            <label htmlFor={`import-pasted-${type}`} className="text-sm font-semibold text-gray-900 mb-1 block">
              Or paste CSV text
            </label>
            <textarea
              id={`import-pasted-${type}`}
              name="pasted"
              rows={4}
              value={pasted}
              onChange={(event) => {
                setPasted(event.target.value);
                setDirty(true);
              }}
              placeholder={placeholder}
              className={`${inputClass} font-mono text-xs`}
            />
            <p className="text-[11px] text-default mt-1 mb-0">A file, when chosen, is used instead of the pasted text.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <button
            type="submit"
            name="mode"
            value="preview"
            disabled={pending}
            className="btn-sm bg-dark text-white border border-dark hover:bg-primary-hover cursor-pointer disabled:opacity-60"
          >
            {pending ? "Checking…" : "Preview"}
          </button>
          {preview && preview.valid > 0 ? (
            <button
              type="submit"
              name="mode"
              value="commit"
              disabled={pending}
              className="btn-sm bg-primary text-white border border-primary cursor-pointer disabled:opacity-60"
            >
              Import {preview.valid} valid row{preview.valid === 1 ? "" : "s"}
            </button>
          ) : null}
          {dirty && state.preview ? (
            <span className="text-xs text-default">Preview again to check the changed input.</span>
          ) : null}
        </div>
      </form>

      {state.ok ? (
        <p role="status" className="text-sm text-success bg-success-transparent rounded-md px-3 py-2 mt-3 mb-0">
          {state.ok}
        </p>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-sm text-danger bg-danger-transparent rounded-md px-3 py-2 mt-3 mb-0">
          {state.error}
        </p>
      ) : null}

      {preview ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <h3 className="text-base text-title mb-0">Preview</h3>
            <span className="text-xs text-default">{preview.total} row{preview.total === 1 ? "" : "s"}</span>
            <span className="text-xs text-success">{preview.valid} ready</span>
            {preview.invalid > 0 ? <span className="text-xs text-danger">{preview.invalid} with errors</span> : null}
          </div>
          {preview.invalid > 0 ? (
            <p className="text-xs text-default mb-2">
              Only rows without errors are imported. Rows with errors stay out; fix them and upload again to add them.
            </p>
          ) : null}
          <div className="overflow-x-auto border border-border-color rounded-md">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-default border-b border-border-color bg-light">
                  <th className={th}>Row</th>
                  <th className={th}>Status</th>
                  {def.columns.map((col) => (
                    <th key={col.key} className={th}>{col.label}</th>
                  ))}
                  <th className={th}>Errors</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => {
                  const bad = row.errors.length > 0;
                  return (
                    <tr key={row.row} className="border-b border-border-color last:border-0 align-top">
                      <td className="py-2 px-2 text-xs text-default whitespace-nowrap">{row.row}</td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            bad ? "bg-danger-transparent text-danger" : "bg-success-transparent text-success"
                          }`}
                        >
                          {bad ? "Fix" : "Ready"}
                        </span>
                      </td>
                      {row.cells.map((cell, index) => (
                        <td key={def.columns[index].key} className="py-2 px-2 text-xs whitespace-nowrap">
                          {cell || <span className="text-default">—</span>}
                        </td>
                      ))}
                      <td className="py-2 px-2 text-xs text-danger" style={{ minWidth: "16rem" }}>
                        {bad ? (
                          <ul className="list-disc pl-4 mb-0">
                            {row.errors.map((error, index) => (
                              <li key={index}>{error}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-default">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
