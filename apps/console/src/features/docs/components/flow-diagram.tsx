/**
 * The payment flow in one picture. Drawn with `currentColor` and the theme's
 * CSS variables, so it follows light and dark mode.
 */
const BOXES = [
  { x: 10, y: 20, label: 'Your page', sub: 'snippet or API' },
  { x: 190, y: 20, label: 'PayBridge', sub: 'creates a Payment' },
  { x: 370, y: 20, label: 'PaymentGateway', sub: 'Customer pays' },
  { x: 550, y: 20, label: 'Webhook Endpoint', sub: 'your server is told' },
];

const SETUP = [
  { x: 10, label: 'Gateway Connection' },
  { x: 190, label: 'Pricing Plan' },
  { x: 370, label: 'Pricing Table' },
  { x: 550, label: 'Keys' },
];

export function FlowDiagram() {
  return (
    <svg
      role="img"
      aria-label="Payment flow: your page asks PayBridge for a Payment, the Customer pays at the PaymentGateway, and PayBridge sends a signed Webhook to your server."
      viewBox="0 0 720 220"
      className="h-auto w-full max-w-3xl text-foreground"
    >
      <defs>
        <marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="currentColor" />
        </marker>
      </defs>
      {BOXES.map((box, index) => (
        <g key={box.label}>
          <rect x={box.x} y={box.y} width={160} height={64} rx={10} fill="var(--card)" stroke="var(--border)" strokeWidth={1.5} />
          <text x={box.x + 80} y={box.y + 29} textAnchor="middle" fontSize={14} fontWeight={600} fill="currentColor">
            {box.label}
          </text>
          <text x={box.x + 80} y={box.y + 48} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">
            {box.sub}
          </text>
          {index < BOXES.length - 1 && (
            <line x1={box.x + 162} y1={52} x2={box.x + 188} y2={52} stroke="currentColor" strokeWidth={1.5} markerEnd="url(#flow-arrow)" />
          )}
        </g>
      ))}
      <text x={10} y={128} fontSize={12} fontWeight={600} fill="var(--muted-foreground)">
        Set up once in the Console, in Test Mode first
      </text>
      {SETUP.map((item) => (
        <g key={item.label}>
          <rect x={item.x} y={140} width={160} height={40} rx={8} fill="var(--muted)" stroke="var(--border)" strokeWidth={1} />
          <text x={item.x + 80} y={165} textAnchor="middle" fontSize={12} fill="currentColor">
            {item.label}
          </text>
        </g>
      ))}
      <text x={10} y={208} fontSize={11} fill="var(--muted-foreground)">
        The Payment appears in Payments; the Webhook appears in Webhook deliveries.
      </text>
    </svg>
  );
}
