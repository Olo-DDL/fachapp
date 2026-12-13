/** Pole formularza z etykietą i komunikatem błędu powiązanym przez aria-describedby. */
import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface BaseProps {
  label: string;
  error?: string;
  hint?: string;
}

export function TextField({ label, error, hint, className, ...rest }: BaseProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const descId = id + '-desc';
  return (
    <div className={`min-w-0 ${className ?? 'mb-4'}`}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        className={`input ${error ? 'input-error' : ''}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? descId : undefined}
        {...rest}
      />
      {(error || hint) && (
        <p id={descId} className={`mt-1 text-sm ${error ? 'font-semibold text-red-700' : 'text-slate-700'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function TextArea({ label, error, hint, ...rest }: BaseProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className="mb-4">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <textarea id={id} rows={3} className={`input ${error ? 'input-error' : ''}`} {...rest} />
      {(error || hint) && <p className={`mt-1 text-sm ${error ? 'font-semibold text-red-700' : 'text-slate-700'}`}>{error ?? hint}</p>}
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className="mb-4">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
