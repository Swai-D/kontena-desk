export const inputClass =
  "w-full px-3 py-2 text-sm border border-border-color rounded-md bg-white focus:outline-none focus:ring-0";

export function TextField({
  label,
  name,
  type = "text",
  defaultValue,
  required,
  placeholder,
  hint,
  inputMode,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string | number | null;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  inputMode?: "numeric" | "text" | "tel" | "email";
}) {
  return (
    <div>
      <label htmlFor={name} className="text-sm font-semibold text-gray-900 mb-1 block">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue ?? ""}
        required={required}
        placeholder={placeholder}
        inputMode={inputMode}
        className={inputClass}
      />
      {hint ? <p className="text-[11px] text-default mt-1 mb-0">{hint}</p> : null}
    </div>
  );
}

export function SelectField({
  label,
  name,
  defaultValue,
  options,
  required,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  options: { value: string; label: string }[];
  required?: boolean;
}) {
  return (
    <div>
      <label htmlFor={name} className="text-sm font-semibold text-gray-900 mb-1 block">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      <select id={name} name={name} defaultValue={defaultValue} required={required} className={inputClass}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
