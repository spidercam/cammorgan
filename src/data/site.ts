import type { ImageMetadata } from 'astro';
import bibleMarrowDark from '../assets/projects/bible-marrow-dark.png';
import bibleMarrowLight from '../assets/projects/bible-marrow-light.png';
import comicStoriesDark from '../assets/projects/comic-stories-dark.png';
import comicStoriesLight from '../assets/projects/comic-stories-light.png';
import philosoflowDark from '../assets/projects/philosoflow-dark.png';
import philosoflowLight from '../assets/projects/philosoflow-light.png';
import seishoDark from '../assets/projects/seisho-study-dark.png';
import seishoLight from '../assets/projects/seisho-study-light.png';
import theochronDark from '../assets/projects/theochron-dark.png';
import theochronLight from '../assets/projects/theochron-light.png';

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
	tone: 'blue' | 'warm';
	shortDescription: string;
	aboutSummary: string;
	lightImage: ImageMetadata;
	darkImage?: ImageMetadata;
}

export const featuredProjects: readonly FeaturedProject[] = [
	{
		name: 'Comic Stories',
		href: 'https://www.comicstories.org/',
		tone: 'warm',
		shortDescription: 'Explore the Golden and Silver Ages of American comics.',
		aboutSummary:
			'Interactive atlas of comic book creators, landmark issues, and stories from 1938 to 1970.',
		lightImage: comicStoriesLight,
		darkImage: comicStoriesDark,
	},
	{
		name: 'Seisho Study',
		href: 'https://www.seishostudy.org/',
		tone: 'blue',
		shortDescription: 'Read the Bible in classical Japanese and English.',
		aboutSummary:
			'Web application for reading and studying the Bible in classical Japanese alongside English.',
		lightImage: seishoLight,
		darkImage: seishoDark,
	},
	{
		name: 'Theochron',
		href: 'https://www.theochron.com/',
		tone: 'warm',
		shortDescription: 'Explore Christian doctrine across traditions.',
		aboutSummary:
			'Interactive web resource for exploring Christian doctrine across historical traditions.',
		lightImage: theochronLight,
		darkImage: theochronDark,
	},
	{
		name: 'Bible Marrow',
		href: 'https://www.biblemarrow.org/',
		tone: 'warm',
		shortDescription: 'Study the Bible verse by verse with original-language tools.',
		aboutSummary:
			'Verse-by-verse Bible study web app pairing Reformed commentaries with original-language Greek, Hebrew, and Aramaic tools.',
		lightImage: bibleMarrowLight,
		darkImage: bibleMarrowDark,
	},
	{
		name: 'Philosoflow',
		href: 'https://www.philosoflow.org/',
		tone: 'blue',
		shortDescription: 'Trace philosophical traditions with maps and timelines.',
		aboutSummary:
			'Interactive atlas of philosophical traditions from antiquity to modern thought with maps and illustrated timelines.',
		lightImage: philosoflowLight,
		darkImage: philosoflowDark,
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
