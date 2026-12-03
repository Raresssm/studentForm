const STEPS = ['Completeaza formularul', 'Semneaza documentul', 'Descarca documentul']

export default function Stepper({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="stepper" aria-label="Progres">
      {STEPS.map((label, index) => {
        const step = index + 1
        const state = step < current ? 'done' : step === current ? 'current' : 'todo'
        return (
          <li key={label} className={`step step-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="step-index">{state === 'done' ? '✓' : step}</span>
            <span className="step-label">{label}</span>
          </li>
        )
      })}
    </ol>
  )
}
