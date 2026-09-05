import styles from './HomePage.module.scss';

const links = [
	{ href: 'https://www.linkedin.com/in/cammorgan/', label: 'LinkedIn' },
	{ href: '/assets/pdfs/Cameron-Morgan_Portfolio.pdf', label: 'Portfolio' },
	{ href: '/assets/pdfs/Cameron-Morgan_Resume.pdf', label: 'Resume/CV' },
	{ href: 'https://dribbble.com/spidercam', label: 'Dribbble' },
	{ href: 'https://inktowonder.substack.com/', label: 'Substack' },
] as const;

export function HomePage() {
	return (
		<div className={styles.main}>
			<div className={styles.top}>
				<h1 className={styles.title}>Cameron Morgan</h1>
			</div>
			<div className={styles.bottom}>
				<nav aria-label="Primary">
					<ul className={styles.list}>
						{links.map(({ href, label }) => (
							<li key={href} className={styles.item}>
								<a className={styles.link} href={href}>
									{label}
								</a>
							</li>
						))}
					</ul>
				</nav>
			</div>
		</div>
	);
}
