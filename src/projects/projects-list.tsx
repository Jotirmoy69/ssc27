import { AnimatedPlusIcon } from './animated-plus-icon';
import type { Project } from './projetcs.data';

type ProjectsListProps = {
  projects: Project[];
  onOpenAlbum: (project: Project, imageEl: HTMLElement) => void;
  onAddAlbum: () => void;
};

/**
 * Almond eye. The upper and lower lids are the same arcs squashed with scaleY,
 * so "closed" is a gentle flat curve and "open" is the full almond — one motion.
 */
function EyeIcon() {
  const stroke = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;

  return (
    <svg
      className="eye-icon"
      xmlns="http://www.w3.org/2000/svg"
      width="64"
      height="64"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle className="eye-icon__pupil" cx="12" cy="12" r="3.2" {...stroke} />
      <path className="eye-icon__lid eye-icon__lid--top" d="M2.5 12C5 8 8.3 6.2 12 6.2S19 8 21.5 12" {...stroke} />
      <path className="eye-icon__lid eye-icon__lid--bottom" d="M2.5 12C5 16 8.3 17.8 12 17.8S19 16 21.5 12" {...stroke} />
      <g className="eye-icon__lashes">
        <path d="M6.4 13.7 5.6 15.5" {...stroke} />
        <path d="M12 14.4v2.1" {...stroke} />
        <path d="M17.6 13.7 18.4 15.5" {...stroke} />
      </g>
    </svg>
  );
}

export function ProjectsList({ projects, onOpenAlbum, onAddAlbum }: ProjectsListProps) {
  return (
    <div className="projects-list">
      <h1 className="projects-list__brand">
        BCPSC SSC 27 School Memories
        <span className="projects-list__brand-aliases">bcpsc-ssc27 · ssc27 · bcpscssc27</span>
      </h1>
      <div className="projects-list__contents">
        {projects.map((project) => (
          <button
            key={project.id}
            type="button"
            className="project"
            onClick={(event) => {
              const imageEl = event.currentTarget.querySelector<HTMLElement>('.project__image');
              if (imageEl) onOpenAlbum(project, imageEl);
            }}
          >
            <p className="project__number">{project.position}</p>
            <span className="project__image">
              <img src={project.image} alt={project.name} draggable={false} />
              <span className="project__icon">
                <EyeIcon />
              </span>
            </span>
          </button>
        ))}

        <button type="button" className="album-add" onClick={onAddAlbum} aria-label="Create new album">
          <p className="project__number">{projects.length + 1}</p>
          <span className="album-add__box">
            <AnimatedPlusIcon className="album-add__icon" />
          </span>
        </button>
      </div>
      <div className="projects-list__preview">
        <p className="projects-years">
          <span>BCPSC</span>
          <span />
          <span>SSC 27</span>
        </p>
      </div>
    </div>
  );
}
