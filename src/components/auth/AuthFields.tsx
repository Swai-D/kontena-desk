"use client";

import { useState } from "react";

const inputClass =
  "w-full px-3 py-2.5 text-sm border border-border-color rounded-md bg-white focus:outline-none focus:ring-0";

export function Field({
  label,
  name,
  type = "text",
  autoComplete,
  placeholder,
  required = true,
  minLength,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  defaultValue?: string;
}) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <div>
      <label htmlFor={name} className="text-sm font-semibold text-gray-900 mb-1 block">
        {label}
      </label>
      <div className="relative">
        {isPassword ? (
          <span className="absolute flex items-center text-default" style={{ left: 12, top: 0, bottom: 0 }}>
            <i className="icon icon-lock" />
          </span>
        ) : null}
        <input
          id={name}
          name={name}
          type={isPassword && show ? "text" : type}
          autoComplete={autoComplete}
          placeholder={placeholder ?? (isPassword ? "************" : undefined)}
          required={required}
          minLength={minLength}
          defaultValue={defaultValue}
          className={inputClass}
          style={isPassword ? { paddingLeft: 36, paddingRight: 40 } : undefined}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute flex items-center px-3 bg-transparent border-0 cursor-pointer text-default"
            style={{ right: 0, top: 0, bottom: 0 }}
          >
            <i className={`icon ${show ? "icon-eye" : "icon-eye-off"}`} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-danger bg-danger-transparent rounded-md px-3 py-2 mb-0">
      {message}
    </p>
  );
}

export function SubmitButton({ children, pending }: { children: React.ReactNode; pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      style={{ opacity: pending ? 0.6 : 1 }}
      className="w-full bg-dark text-white py-2.5 rounded-md text-sm font-semibold hover:bg-primary-hover cursor-pointer"
    >
      {pending ? "Please wait…" : children}
    </button>
  );
}
