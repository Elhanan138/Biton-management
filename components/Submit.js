'use client';
import { useFormStatus } from 'react-dom';

export default function Submit({ children, className = 'btn btn-primary', style, confirm, name, value, title, formAction }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      style={style}
      disabled={pending}
      name={name}
      value={value}
      title={title}
      formAction={formAction}
      aria-label={title}
      onClick={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}
    >
      {pending ? '...' : children}
    </button>
  );
}
