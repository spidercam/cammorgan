export const site = {
	url: 'https://www.cammorgan.com',
	name: 'Cameron Morgan',
	alternateName: 'Cam Morgan',
	jobTitle: 'Web & Graphic Designer',
	defaultTitle: 'Cameron Morgan — Web & Graphic Designer',
	defaultDescription:
		'Cameron Morgan (Cam Morgan) is a web and graphic designer with 20+ years of experience in UX, web design, brand identity, and web projects.',
	ogImagePath: '/og-image.png',
	ogImageAlt: 'Cameron Morgan — Web & Graphic Designer',
	employer: {
		name: 'Blue Letter Bible',
		url: 'https://www.blueletterbible.org/',
	},
	alumniOf: 'University of California, Irvine',
	knowsAbout: [
		'UX Design',
		'Web Design',
		'Graphic Design',
		'Brand Identity',
		'UI Design',
		'Design Systems',
		'HTML/CSS',
		'Figma',
	],
} as const;

export interface SocialLink {
	label: string;
	href: string;
}

export const socialLinks: readonly SocialLink[] = [
	{ label: 'GitHub', href: 'https://github.com/spidercam' },
	{ label: 'LinkedIn', href: 'https://www.linkedin.com/in/cammorgan/' },
	{ label: 'Dribbble', href: 'https://dribbble.com/spidercam' },
	{ label: 'Substack', href: 'https://inktowonder.substack.com/' },
];

export const documents = {
	portfolio: {
		label: 'Portfolio',
		href: '/assets/pdfs/Cameron-Morgan_Portfolio.pdf',
		sizeHint: 'PDF, 2 MB',
	},
	resume: {
		label: 'Resume/CV',
		href: '/assets/pdfs/Cameron-Morgan_Resume.pdf',
		sizeHint: 'PDF, 212 KB',
	},
} as const;

export interface FeaturedProject {
	name: string;
	href: string;
	shortDescription: string;
	aboutSummary: string;
}

export const featuredProjects: readonly FeaturedProject[] = [
	{
		name: 'Seisho Study',
		href: 'https://www.seishostudy.org/',
		shortDescription: 'The Bible in classical Japanese and English',
		aboutSummary:
			'Web application for reading and studying the Bible in classical Japanese alongside English.',
	},
	{
		name: 'Philosoflow',
		href: 'https://www.philosoflow.org/',
		shortDescription: 'Maps and timelines of philosophy',
		aboutSummary:
			'Interactive atlas of philosophical traditions from antiquity to modern thought with maps and illustrated timelines.',
	},
	{
		name: 'Bible Marrow',
		href: 'https://www.biblemarrow.org/',
		shortDescription: 'Verse-by-verse study in the original languages',
		aboutSummary:
			'Verse-by-verse Bible study web app pairing Reformed commentaries with original-language Greek, Hebrew, and Aramaic tools.',
	},
	{
		name: 'Theochron',
		href: 'https://www.theochron.com/',
		shortDescription: 'Christian doctrine across traditions',
		aboutSummary:
			'Interactive web resource for exploring Christian doctrine across historical traditions.',
	},
	{
		name: 'Comic Stories',
		href: 'https://www.comicstories.org/',
		shortDescription: 'American comics from the Golden Age to the Modern Age',
		aboutSummary:
			'Interactive atlas of American comics, featuring creators, landmark issues, and stories.',
	},
];

export function createPersonJsonLd(description: string = site.defaultDescription) {
	return {
		'@type': 'Person',
		'@id': `${site.url}/#person`,
		name: site.name,
		alternateName: site.alternateName,
		jobTitle: site.jobTitle,
		description,
		url: `${site.url}/`,
		image: `${site.url}${site.ogImagePath}`,
		worksFor: {
			'@type': 'Organization',
			name: site.employer.name,
			url: site.employer.url,
		},
		alumniOf: {
			'@type': 'CollegeOrUniversity',
			name: site.alumniOf,
		},
		knowsAbout: [...site.knowsAbout],
		sameAs: socialLinks.map((link) => link.href),
	};
}

export function serializeJsonLd(data: unknown): string {
	return JSON.stringify(data).replaceAll('<', '\\u003c');
}

export async function hashInlineScript(source: string): Promise<`sha256-${string}`> {
	const digest = new Uint8Array(
		await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source)),
	);
	return `sha256-${btoa(String.fromCharCode(...digest))}`;
}
