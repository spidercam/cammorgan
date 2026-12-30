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
		text: 'I believe in Christianity as I believe that the Sun has risen, not only because I see it, but because by it I see everything else.',
		author: 'C.S. Lewis',
		source: 'Is Theology Poetry?',
	},
	{
		text: 'Nearly all the wisdom we possess, that is to say, true and sound wisdom, consists of two parts: the knowledge of God and of ourselves.',
		author: 'John Calvin',
		source: 'Institutes of the Christian Religion',
	},
	{
		text: 'We make still by the law in which we’re made.',
		author: 'J.R.R. Tolkien',
		source: 'Mythopoeia',
	},
	{
		text: 'The heavens declare the glory of God; and the firmament sheweth his handywork.',
		author: 'Psalm 19:1',
		translation: 'KJV',
	},
	{
		text: 'Fantasy remains a human right: we make in our measure and in our derivative mode, because we are made: and not only made, but made in the image and likeness of a Maker.',
		author: 'J.R.R. Tolkien',
		source: 'On Fairy-Stories',
	},
	{
		text: 'Man’s chief end is to glorify God, and to enjoy him forever.',
		author: 'Westminster Shorter Catechism',
		source: 'Q. 1',
	},
	{
		text: 'We rearrange elements He has provided.',
		author: 'C.S. Lewis',
		source: 'Letter to Sister Penelope',
	},
	{
		text: 'All things were created through Him and for Him. He is before all things, and in Him all things hold together.',
		author: 'Colossians 1:16–17',
		translation: 'BSB',
	},
	{
		text: 'If I find in myself a desire which no experience in this world can satisfy, the most probable explanation is that I was made for another world.',
		author: 'C.S. Lewis',
		source: 'Mere Christianity',
	},
	{
		text: 'There is not a square inch in the whole domain of our human existence over which Christ, who is Sovereign over all, does not cry, “Mine!”',
		author: 'Abraham Kuyper',
		source: 'Sphere Sovereignty',
	},
	{
		text: 'What really happens is that the story-maker proves a successful “sub-creator.” He makes a Secondary World which your mind can enter.',
		author: 'J.R.R. Tolkien',
		source: 'On Fairy-Stories',
	},
	{
		text: 'The grass withereth, the flower fadeth: but the word of our God shall stand for ever.',
		author: 'Isaiah 40:8',
		translation: 'KJV',
	},
	{
		text: 'For like a shaft, clear and cold, the thought pierced him that in the end the Shadow was only a small and passing thing: there was light and high beauty for ever beyond its reach.',
		author: 'J.R.R. Tolkien',
		source: 'The Return of the King',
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
		text: 'Joy is the serious business of Heaven.',
		author: 'C.S. Lewis',
		source: 'Letters to Malcolm',
	},
	{
		text: 'There is no attribute of God more comforting to his children than the doctrine of Divine Sovereignty.',
		author: 'Charles Spurgeon',
		source: 'Divine Sovereignty',
	},
	{
		text: 'When you painted on earth—at least in your earlier days—it was because you caught glimpses of Heaven in the earthly landscape.',
		author: 'C.S. Lewis',
		source: 'The Great Divorce',
	},
	{
		text: 'For God, who said, “Let light shine out of darkness,” made His light shine in our hearts to give us the light of the knowledge of the glory of God in the face of Jesus Christ.',
		author: '2 Corinthians 4:6',
		translation: 'BSB',
	},
	{
		text: 'All we have to decide is what to do with the time that is given us.',
		author: 'J.R.R. Tolkien',
		source: 'The Fellowship of the Ring',
	},
	{
		text: 'God, and God alone, is man’s highest good.',
		author: 'Herman Bavinck',
		source: 'Our Reasonable Faith',
	},
];
