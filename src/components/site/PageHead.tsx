/* Page heading in the reference's pattern: a "// comment" line, a light title with a medium italic tail, a lead, an aside. */
export function PageHead({ comment, title, tail, lead, aside, children }: { comment: string; title: string; tail?: string; lead?: React.ReactNode; aside?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="wrap pb-10 pt-16 max-md:pt-10">
      <p className="cm m-0" data-reveal>
        {comment}
      </p>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
        <h1 className="h2 max-w-[900px]" data-reveal style={{ ["--delay" as string]: 60 }}>
          {title} {tail ? <em>{tail}</em> : null}
        </h1>
        {aside ? (
          <div className="cm" data-reveal style={{ ["--delay" as string]: 120 }}>
            {aside}
          </div>
        ) : null}
      </div>
      {lead ? (
        <div className="lead mt-6 max-w-[760px]" data-reveal style={{ ["--delay" as string]: 160 }}>
          {lead}
        </div>
      ) : null}
      {children}
    </section>
  );
}
