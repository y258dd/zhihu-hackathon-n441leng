export type Step = 1 | 2 | 3 | 4;

const STEPS: { id: Step; label: string }[] = [
  { id: 1, label: "客户询盘" },
  { id: 2, label: "工厂货源" },
  { id: 3, label: "换算条件" },
  { id: 4, label: "预览导出" },
];

export function Stepper({
  current,
  reached,
  done,
  onJump,
}: {
  current: Step;
  reached: Step;
  done: Record<Step, boolean>;
  onJump: (step: Step) => void;
}) {
  return (
    <nav className="stepper" aria-label="报价步骤">
      {STEPS.map((item) => {
        const state =
          item.id === current ? "current" : done[item.id] ? "done" : "todo";
        return (
          <button
            key={item.id}
            type="button"
            className={state}
            disabled={item.id > reached}
            onClick={() => onJump(item.id)}
          >
            <span className="dot" aria-hidden="true">
              {item.id === current || !done[item.id] ? item.id : "✓"}
            </span>
            <span className="name">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
