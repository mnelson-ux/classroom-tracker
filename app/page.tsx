import { SCHOOLS } from '@/lib/schools'

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 p-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-ink">Smart Hall Pass</h1>
        <p className="mt-2 text-muted">Choose your school</p>
      </div>
      <div className="grid w-full max-w-md gap-4">
        {SCHOOLS.map((s) => (
          <a
            key={s.id}
            href={`/${s.id}`}
            className="rounded-2xl bg-brand px-8 py-6 text-center text-xl font-bold text-white shadow-[0_14px_28px_-10px_rgba(91,75,230,.7)] transition hover:-translate-y-0.5 hover:brightness-105"
          >
            {s.label}
          </a>
        ))}
      </div>
    </div>
  )
}
