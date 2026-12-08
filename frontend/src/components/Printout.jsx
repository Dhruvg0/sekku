import Mascot from "./Mascot.jsx";

/** Sample listing only. This is not the visitor's code. */
const LINES = [
  [41, '@router.post("/webhooks/stripe")'],
  [42, "async def stripe_webhook(request: Request):"],
  [43, "    payload = await request.body()"],
  [44, '    signature = request.headers.get("stripe-signature", "")', "warn"],
  [45, "    expected = sign(payload, settings.stripe_secret)"],
  [46, ""],
  [47, "    if signature == expected:", "crit"],
  [48, "        event = json.loads(payload)"],
  [49, "        await handle_event(event)"],
  [50, '        return {"ok": True}'],
  [51, ""],
  [52, "    raise HTTPException(status_code=400)"],
];

/* offset = which row of the note's 5-row span lines up with the marked line */
const NOTES = {
  44: { sev: "warning", offset: 3, title: "Missing header is not rejected", text: "A missing header becomes an empty string. Return 400 before computing the signature." },
  47: { sev: "critical", offset: 1, title: "Signature compared with ==", text: "A plain equality check leaks timing. Use hmac.compare_digest(expected, signature)." },
};

export default function Printout() {
  return (
    <figure className="print">
      <figcaption className="print-cap">
        <span>acme/payments-api / app/api/webhooks.py</span>
        <span className="tag">sample listing</span>
      </figcaption>
      <div className="sheet">
        <div className="sheet-paper" aria-hidden="true" />
        {LINES.map(([n, code, mark], i) => (
          <div className="row" style={{ gridRow: i + 1 }} key={n}>
            <span className="ln">{n}</span>
            <code className={mark ? `code mark-${mark}` : "code"}>{code || " "}</code>
          </div>
        ))}
        {LINES.filter(([n]) => NOTES[n]).map(([n, , mark]) => {
          const note = NOTES[n];
          const i = LINES.findIndex(([line]) => line === n);
          return (
            <aside
              className={`note sev-${note.sev}`}
              style={{ gridRow: `${i + 1 - note.offset} / span 5`, "--anchor": `${(note.offset + 0.5) * 26}px` }}
              key={n}
              data-mark={mark}
            >
              <span className="hi">{note.sev}</span>
              <strong>{note.title}</strong>
              <p>{note.text}</p>
            </aside>
          );
        })}
        <div className="sheet-stamp" aria-hidden="true">
          <b className="display">78</b>
          <small>of 100</small>
        </div>
      </div>
      <div className="print-sek" aria-hidden="true">
        <Mascot size={118} mood="reading" />
      </div>
    </figure>
  );
}
