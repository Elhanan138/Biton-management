'use client';
// select ששולח את הטופס מיד עם הבחירה (שינוי סטטוס מהיר בקנבן)
export default function AutoSelect({ children, ...props }) {
  return <select {...props} onChange={(e) => e.target.form.requestSubmit()}>{children}</select>;
}
