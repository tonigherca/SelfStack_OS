import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col justify-between px-6 py-8 sm:px-12 md:px-20">
      {/* Top Bar */}
      <header className="flex items-center justify-between border-b border-border pb-6">
        <div className="flex items-center gap-3">
          <span className="inline-block h-2 w-2 rounded-full bg-accent" />
          <span className="text-xs uppercase tracking-[0.22em] text-foreground">
            SelfStack
          </span>
        </div>
        <div className="flex items-center gap-5 text-xs text-muted">
          <ThemeToggle />
          <Link
            href="/studio?demo=1"
            className="hidden sm:inline hover:text-foreground"
          >
            Live Sample Studio
          </Link>
          <Link
            href="/auth"
            className="hover:text-foreground"
          >
            Sign in
          </Link>
          <Link
            href="/onboarding"
            className="text-foreground underline-offset-4 hover:underline"
          >
            Enter →
          </Link>
        </div>
      </header>

      {/* Hero */}
      <main className="mx-auto my-auto w-full max-w-4xl py-16 sm:py-20">
        <p className="mb-8 text-xs uppercase tracking-[0.24em] text-accent">
          For solo tech founders who ship more than they speak
        </p>

        <h1 className="font-editorial text-4xl font-light leading-[1.08] tracking-tight text-foreground sm:text-6xl md:text-7xl">
          Everyone can build now.
          <br />
          <span className="text-muted">Almost no one gets chosen.</span>
        </h1>

        <p className="mt-10 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
          SelfStack extracts the real patterns from what you&apos;ve already built,
          shapes your point of view through structured dialogue, and catches
          when your writing drifts into LinkedIn slop — before you publish.
        </p>

        <div className="mt-12 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-3 border border-foreground bg-foreground px-6 py-3.5 text-xs uppercase tracking-[0.18em] text-background transition-colors hover:bg-transparent hover:text-foreground"
          >
            Find my Founder Narrative
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            href="/studio?demo=1"
            className="inline-flex items-center gap-2 border border-border-strong px-5 py-3.5 text-xs uppercase tracking-[0.16em] text-foreground transition-colors hover:border-foreground"
          >
            Explore Sample Founder
          </Link>
        </div>
        <p className="mt-4 text-xs text-muted">
          No content calendar. No generic templates. Powered by Amazon Bedrock
          (Nova + Claude + Titan Embeddings) on AWS Amplify Gen 3.
        </p>

        {/* Inverted Social Proof (Filter, not validate) */}
        <section className="mt-20 grid gap-8 border-t border-border pt-10 sm:grid-cols-2">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-muted">
              Not built for
            </p>
            <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-muted">
              <li>— Founders looking for 30 viral hooks a week</li>
              <li>— Performative thought leadership without code underneath</li>
              <li>— Teams outsourcing their voice to a ghostwriter</li>
            </ul>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-accent">
              Built for
            </p>
            <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-foreground/90">
              <li>— Builders who stay up until 3am solving real edge cases</li>
              <li>— Technical founders with something real to say and no system</li>
              <li>— People who want to be findable and credible without performing</li>
            </ul>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="flex flex-col justify-between gap-3 border-t border-border pt-6 text-[11px] text-muted sm:flex-row">
        <span>SelfStack Open Source · Built on AWS Amplify Gen 3 &amp; Bedrock</span>
        <span>Extraction → Shaping Wizard → Conductor Studio</span>
      </footer>
    </div>
  );
}
