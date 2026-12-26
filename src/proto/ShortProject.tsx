import type { NavigateFunction, Project } from "../types";
import Clip from "./Clip";
import NextStepCard from "./NextStepCard";
import { beatMedia, fullMedia, nextStep, pitches, projectLinks, type NextStep } from "./pitches";
import type { FormatId } from "./variant";

interface ShortProjectProps {
  project: Project;
  next: Project;
  format: FormatId;
  step?: NextStep;
  did?: string;
  onNext: () => void;
  onNavigate?: NavigateFunction;
}

/** What I did, built with, status and link, readable in one look. */
function Glance({ project, did }: { project: Project; did?: string }) {
  const links = projectLinks(project);
  return (
    <dl className="glance">
      <div className="glance__wide">
        <dt>What I did</dt>
        <dd>{did ?? pitches[project.id].did}</dd>
      </div>
      <div>
        <dt>Built with</dt>
        <dd>{project.tech.slice(0, 4).join(", ")}</dd>
      </div>
      <div>
        <dt>Status</dt>
        <dd>{pitches[project.id].proof}</dd>
      </div>
      {links.length > 0 && (
        <div>
          <dt>Link</dt>
          <dd>
            {links.map((link) => (
              <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">{link.label} <span aria-hidden="true">↗</span></a>
            ))}
          </dd>
        </div>
      )}
    </dl>
  );
}

function Beats({ project }: { project: Project }) {
  const { beats } = pitches[project.id];
  return (
    <ol className={"beats beats--" + beats.length}>
      {beats.map((beat) => {
        const media = beatMedia(beat);
        return (
          <li key={beat.title}>
            {media && (
              <div data-enter="media" className="beats__screen">
                <Clip media={media} label={beat.title} whenVisible className="absolute inset-0" position="object-center" />
              </div>
            )}
            <div>
              <h2 data-enter="heading">{beat.title}</h2>
              <p data-enter="copy">{beat.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Everything the short page leaves out, word for word, one press away. */
function FullStory({ project }: { project: Project }) {
  const { contribution, problem, solution, impact, highlights } = project.detailedDescription;
  const steps = project.detailLayout === "hackathon" && project.storySteps
    ? [{ title: "What I owned", text: contribution }, ...project.storySteps.map((step) => ({ title: step.title, text: step.description }))]
    : [{ title: "What I owned", text: contribution }, { title: "The problem", text: problem }, { title: "How I built it", text: solution }, { title: "Where it stands", text: impact }];
  return (
    <details className="full-story">
      <summary>Read the full story</summary>
      <div className="full-story__body">
        {steps.map((step) => (
          <section key={step.title}>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </section>
        ))}
        <section>
          <h3>Details</h3>
          <ul>{highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}</ul>
        </section>
        <section>
          <h3>Everything it's built with</h3>
          <p>{project.tech.join(", ")}</p>
        </section>
      </div>
    </details>
  );
}

function Lead({ project, format }: { project: Project; format: FormatId }) {
  const pitch = pitches[project.id];
  const clip = <Clip media={fullMedia(project)} label={`${project.title} in use`} pausable className="absolute inset-0" />;
  if (format === "cases") {
    return (
      <header className="lead lead--case">
        <div className="lead__screen" data-carry-target>{clip}</div>
        <div>
          <h1>{project.title}</h1>
          <p className="lead__what">{pitch.what}</p>
          <dl className="case-lines">
            <div><dt>The problem</dt><dd>{pitch.problem}</dd></div>
            <div><dt>How it turned out</dt><dd>{pitch.outcome}</dd></div>
          </dl>
        </div>
      </header>
    );
  }
  if (format === "tapes") {
    return (
      <header className="lead lead--tape">
        <div className="lead__cabinet"><div className="lead__screen" data-carry-target>{clip}</div></div>
        <div className="tape-label">
          <h1>{project.title}</h1>
          <p>{pitch.what}</p>
        </div>
      </header>
    );
  }
  return (
    <header className="lead lead--surf">
      <div className="lead__screen" data-carry-target>{clip}</div>
      <div className="lead__copy">
        <h1>{project.title}</h1>
        <p className="lead__what">{pitch.what}</p>
      </div>
    </header>
  );
}

/** One project, short: the clip, one strip of facts, a few pictured beats, and the long story folded. */
export default function ShortProject({ project, next, format, step, did, onNext, onNavigate }: ShortProjectProps) {
  return (
    <div
      className="short-project h-full overflow-y-auto overscroll-y-contain outline-none"
      data-crt-scroll-container
      data-project={project.id}
      tabIndex={-1}
    >
      <article>
        <Lead project={project} format={format} />
        <div className="short-project__body">
          <Glance project={project} did={did} />
          <Beats project={project} />
          <FullStory project={project} />
          <NextStepCard step={step ?? nextStep(project)} onNavigate={onNavigate} className="short-project__next" />
          <button type="button" className="next-channel" onClick={onNext}>
            Next: <b>{next.title}</b> <span aria-hidden="true">→</span>
          </button>
        </div>
      </article>
    </div>
  );
}
