export type ScriptureTranslation = 'BSB' | 'KJV';

export interface Quote {
	text: string;
	author: string;
	source?: string;
	translation?: ScriptureTranslation;
}

export const quotes: readonly Quote[] = [
	{
		text: 'For from Him and through Him and to Him are all things. To Him be the glory forever! Amen.',
		author: 'Romans 11:36',
		translation: 'BSB',
	},
	{
		text: 'Nearly all the wisdom we possess, that is to say, true and sound wisdom, consists of two parts: the knowledge of God and of ourselves.',
		author: 'John Calvin',
		source: 'Institutes of the Christian Religion',
	},
	{
		text: 'The heavens declare the glory of God; and the firmament sheweth his handywork.',
		author: 'Psalm 19:1',
		translation: 'KJV',
	},
	{
		text: 'Man’s chief end is to glorify God, and to enjoy him forever.',
		author: 'Westminster Shorter Catechism',
		source: 'Q. 1',
	},
	{
		text: 'All things were created through Him and for Him. He is before all things, and in Him all things hold together.',
		author: 'Colossians 1:16–17',
		translation: 'BSB',
	},
	{
		text: 'There is not a square inch in the whole domain of our human existence over which Christ, who is Sovereign over all, does not cry, “Mine!”',
		author: 'Abraham Kuyper',
		source: 'Sphere Sovereignty',
	},
	{
		text: 'The grass withereth, the flower fadeth: but the word of our God shall stand for ever.',
		author: 'Isaiah 40:8',
		translation: 'KJV',
	},
	{
		text: 'God is glorified not only by his glory’s being seen, but by its being rejoiced in.',
		author: 'Jonathan Edwards',
		source: 'The End for Which God Created the World',
	},
	{
		text: 'One thing I have asked of the LORD; this is what I desire: to dwell in the house of the LORD all the days of my life, to gaze on the beauty of the LORD and seek Him in His temple.',
		author: 'Psalm 27:4',
		translation: 'BSB',
	},
	{
		text: 'The sovereignty of God is the pillow upon which the child of God rests his head at night.',
		author: 'Charles Spurgeon',
	},
	{
		text: 'For God, who said, “Let light shine out of darkness,” made His light shine in our hearts to give us the light of the knowledge of the glory of God in the face of Jesus Christ.',
		author: '2 Corinthians 4:6',
		translation: 'BSB',
	},
	{
		text: 'God, and God alone, is man’s highest good.',
		author: 'Herman Bavinck',
		source: 'Our Reasonable Faith',
	},
];
