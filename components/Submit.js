'use client';
import { useFormStatus } from 'react-dom';
import { confirmClick } from './Confirm';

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
      onClick={(e) => confirmClick(e, confirm)}
    >
      {pending ? '...' : children}
    </button>
  );
}
