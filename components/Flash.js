export default function Flash({ sp }) {
  if (!sp) return null;
  return (
    <>
      {sp.msg && <div className="alert alert-ok" role="status">{sp.msg}</div>}
      {sp.err && <div className="alert alert-err" role="alert">{sp.err}</div>}
    </>
  );
}
