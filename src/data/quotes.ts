export interface Quote {
	text: string;
	author: string;
	source?: string;
}

export const quotes: readonly Quote[] = [
	{
		text: 'For from him and through him and to him are all things. To him be glory forever. Amen.',
		author: 'Romans 11:36',
	},
	{
		text: 'Nearly all the wisdom we possess, that is to say, true and sound wisdom, consists of two parts: the knowledge of God and of ourselves.',
		author: 'John Calvin',
		source: 'Institutes of the Christian Religion',
	},
	{
		text: 'The heavens declare the glory of God, and the sky above proclaims his handiwork.',
		author: 'Psalm 19:1',
	},
	{
		text: 'Man’s chief end is to glorify God, and to enjoy him forever.',
		author: 'Westminster Shorter Catechism',
		source: 'Q. 1',
	},
	{
		text: 'All things were created through him and for him. And he is before all things, and in him all things hold together.',
		author: 'Colossians 1:16–17',
	},
	{
		text: 'There is not a square inch in the whole domain of our human existence over which Christ, who is Sovereign over all, does not cry, “Mine!”',
		author: 'Abraham Kuyper',
		source: 'Sphere Sovereignty',
	},
	{
		text: 'The grass withers, the flower fades, but the word of our God will stand forever.',
		author: 'Isaiah 40:8',
	},
	{
		text: 'God is glorified not only by his glory’s being seen, but by its being rejoiced in.',
		author: 'Jonathan Edwards',
		source: 'The End for Which God Created the World',
	},
	{
		text: 'One thing have I asked of the Lord, that will I seek after: that I may dwell in the house of the Lord all the days of my life, to gaze upon the beauty of the Lord.',
		author: 'Psalm 27:4',
	},
	{
		text: 'The sovereignty of God is the pillow upon which the child of God rests his head at night.',
		author: 'Charles Spurgeon',
	},
	{
		text: 'For God, who said, “Let light shine out of darkness,” has shone in our hearts to give the light of the knowledge of the glory of God in the face of Jesus Christ.',
		author: '2 Corinthians 4:6',
	},
	{
		text: 'God, and God alone, is man’s highest good.',
		author: 'Herman Bavinck',
		source: 'Our Reasonable Faith',
	},
];
