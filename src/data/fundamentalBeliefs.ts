export type BeliefCategory =
  | 'God'
  | 'Humanity'
  | 'Salvation'
  | 'Church'
  | 'Daily Living'
  | 'Restoration';

export interface FundamentalBelief {
  number: number;
  title: string;
  category: BeliefCategory;
  summary: string;
  scriptures: string;
  slug: string;
}

export const ADVENTIST_BELIEFS_URL = 'https://www.adventist.org/beliefs/';

export const BELIEF_CATEGORIES: BeliefCategory[] = [
  'God',
  'Humanity',
  'Salvation',
  'Church',
  'Daily Living',
  'Restoration',
];

export const FUNDAMENTAL_BELIEFS: FundamentalBelief[] = [
  // God (1–5)
  {
    number: 1,
    title: 'The Holy Scriptures',
    category: 'God',
    summary:
      'The Old and New Testaments are the written Word of God, given by divine inspiration, and serve as the supreme authority for faith, doctrine, and Christian living.',
    scriptures: '2 Tim. 3:16–17; 2 Pet. 1:20–21; Ps. 119:105',
    slug: 'holy-scriptures',
  },
  {
    number: 2,
    title: 'The Trinity',
    category: 'God',
    summary:
      'There is one God: Father, Son, and Holy Spirit—a unity of three co-eternal Persons who are immortal, all-powerful, all-knowing, and worthy of eternal worship.',
    scriptures: 'Deut. 6:4; Matt. 28:19; 2 Cor. 13:14',
    slug: 'trinity',
  },
  {
    number: 3,
    title: 'God the Father',
    category: 'God',
    summary:
      'The eternal Father is the Creator, Source, Sustainer, and Sovereign of all creation—just, holy, merciful, gracious, and revealed fully through His Son.',
    scriptures: 'Gen. 1:1; John 3:16; 1 Cor. 8:6',
    slug: 'father',
  },
  {
    number: 4,
    title: 'God the Son',
    category: 'God',
    summary:
      'God the eternal Son became incarnate in Jesus Christ—forever truly God and truly human—to reveal God’s character, redeem humanity, and intercede for us in heaven.',
    scriptures: 'John 1:1–3, 14; Phil. 2:5–11; Heb. 2:9–18',
    slug: 'son',
  },
  {
    number: 5,
    title: 'God the Holy Spirit',
    category: 'God',
    summary:
      'The eternal Spirit inspires Scripture, convicts of sin, renews believers in God’s image, empowers the church for witness, and bestows spiritual gifts.',
    scriptures: 'John 14:16–18; 16:7–13; Acts 1:8',
    slug: 'holy-spirit',
  },

  // Humanity (6–7)
  {
    number: 6,
    title: 'Creation',
    category: 'Humanity',
    summary:
      'God created the heavens, the earth, and all life in six literal days, resting on the seventh day as a lasting memorial of His creative power and love.',
    scriptures: 'Gen. 1–2; Exod. 20:8–11; Heb. 11:3',
    slug: 'creation',
  },
  {
    number: 7,
    title: 'The Nature of Humanity',
    category: 'Humanity',
    summary:
      'Men and women were made in God’s image as whole persons (body, mind, and spirit) with freedom of choice; through disobedience, humanity fell under sin and needs restoration in Christ.',
    scriptures: 'Gen. 1:26–28; Ps. 8:4–8; Rom. 5:12–17',
    slug: 'nature-of-humanity',
  },

  // Salvation (8–11)
  {
    number: 8,
    title: 'The Great Controversy',
    category: 'Salvation',
    summary:
      'All humanity is involved in a cosmic conflict between Christ and Satan over God’s character, His law, and His sovereignty—a conflict already defeated at the cross.',
    scriptures: 'Rev. 12:4–9; Job 1–2; Rom. 1:19–32',
    slug: 'great-controversy',
  },
  {
    number: 9,
    title: 'The Life, Death, and Resurrection of Christ',
    category: 'Salvation',
    summary:
      'Through Christ’s spotless life, sacrificial death on the cross, and literal resurrection, God provided the sole means of atonement and eternal life for all who believe.',
    scriptures: 'John 3:16; 1 Cor. 15:3–4; 2 Cor. 5:14–21',
    slug: 'life-death-and-resurrection-of-christ',
  },
  {
    number: 10,
    title: 'The Experience of Salvation',
    category: 'Salvation',
    summary:
      'Salvation is received strictly by grace through faith in Jesus Christ, bringing repentance, forgiveness, new birth, justification, and adoption into God’s family.',
    scriptures: 'Eph. 2:4–10; Rom. 3:21–26; 1 John 1:9',
    slug: 'experience-of-salvation',
  },
  {
    number: 11,
    title: 'Growing in Christ',
    category: 'Salvation',
    summary:
      'Jesus triumphed over evil and calls believers to abide in Him daily through prayer, Scripture study, worship, fellowship, and loving service to others.',
    scriptures: 'Col. 2:6–15; Gal. 5:22–25; Matt. 20:25–28',
    slug: 'growing-in-christ',
  },

  // Church (12–18)
  {
    number: 12,
    title: 'The Church',
    category: 'Church',
    summary:
      'The church is the community of believers who confess Jesus Christ as Lord and Savior, uniting in worship, instruction in the Word, service, and proclamation of the gospel.',
    scriptures: 'Matt. 16:18; Acts 2:42–47; Eph. 1:22–23',
    slug: 'church',
  },
  {
    number: 13,
    title: 'The Remnant and Its Mission',
    category: 'Church',
    summary:
      'In the last days, God has called a remnant to keep His commandments and the faith of Jesus, proclaiming the three angels’ messages to prepare the world for Christ’s return.',
    scriptures: 'Rev. 12:17; 14:6–12; 18:1–4',
    slug: 'remnant-and-its-mission',
  },
  {
    number: 14,
    title: 'Unity in the Body of Christ',
    category: 'Church',
    summary:
      'The church is one body drawn from every nation, language, and background—all equal in Christ, without distinction of race, culture, status, or gender.',
    scriptures: 'Gal. 3:26–29; Eph. 4:1–6; 1 Cor. 12:12–14',
    slug: 'unity-in-the-body-of-christ',
  },
  {
    number: 15,
    title: 'Baptism',
    category: 'Church',
    summary:
      'By baptism by immersion, believers publicly express faith in Christ’s death and resurrection, dying to sin and rising to walk in newness of life.',
    scriptures: 'Rom. 6:1–6; Matt. 28:19–20; Acts 2:38',
    slug: 'baptism',
  },
  {
    number: 16,
    title: 'The Lord’s Supper',
    category: 'Church',
    summary:
      'Through the ordinance of foot washing and sharing unleavened bread and unfermented grape juice, believers remember Christ’s sacrifice and anticipate His return.',
    scriptures: '1 Cor. 11:23–30; John 13:1–17; Matt. 26:17–30',
    slug: 'lords-supper',
  },
  {
    number: 17,
    title: 'Spiritual Gifts and Ministries',
    category: 'Church',
    summary:
      'God equips every member with spiritual gifts—including teaching, music, hospitality, administration, and service—to build up the church and bless the world.',
    scriptures: '1 Cor. 12:4–11; Rom. 12:4–8; Eph. 4:8–16',
    slug: 'spiritual-gifts-and-ministries',
  },
  {
    number: 18,
    title: 'The Gift of Prophecy',
    category: 'Church',
    summary:
      'Prophecy is one of the Spirit’s gifts and an identifying mark of the remnant church, manifested in the ministry of Ellen G. White as a messenger pointing back to the Bible.',
    scriptures: 'Joel 2:28–29; Rev. 12:17; 19:10',
    slug: 'gift-of-prophecy',
  },

  // Daily Living (19–23)
  {
    number: 19,
    title: 'The Law of God',
    category: 'Daily Living',
    summary:
      'The great principles of God’s eternal law are embodied in the Ten Commandments and lived out perfectly by Christ, expressing God’s love, will, and standard for life.',
    scriptures: 'Exod. 20:1–17; Matt. 5:17–20; Rom. 7:12',
    slug: 'law-of-god',
  },
  {
    number: 20,
    title: 'The Sabbath',
    category: 'Daily Living',
    summary:
      'After six days of Creation, God blessed and sanctified the seventh day (Saturday, sunset Friday to sunset Saturday) as a joyful day of rest, worship, and communion with Him.',
    scriptures: 'Gen. 2:1–3; Exod. 20:8–11; Luke 4:16',
    slug: 'sabbath',
  },
  {
    number: 21,
    title: 'Stewardship',
    category: 'Daily Living',
    summary:
      'Believers are faithful stewards of God’s blessings—honoring Him with time, talents, health, creation, tithes, and freewill offerings for His mission.',
    scriptures: 'Mal. 3:8–12; 1 Cor. 4:1–2; 2 Cor. 9:6–15',
    slug: 'stewardship',
  },
  {
    number: 22,
    title: 'Christian Behavior',
    category: 'Daily Living',
    summary:
      'Called to reflect Christ’s character in every part of life—including music, dress, speech, recreation, and wholesome health habits—believers honor God with mind and body.',
    scriptures: 'Rom. 12:1–2; 1 Cor. 10:31; Phil. 4:8',
    slug: 'christian-behavior',
  },
  {
    number: 23,
    title: 'Marriage and the Family',
    category: 'Daily Living',
    summary:
      'Marriage was established by God in Eden as a lifelong covenant between one man and one woman, forming the loving foundation for faithful families and strong communities.',
    scriptures: 'Gen. 2:18–25; Eph. 5:21–33; Deut. 6:5–9',
    slug: 'marriage-and-the-family',
  },

  // Restoration (24–28)
  {
    number: 24,
    title: 'Christ’s Ministry in the Heavenly Sanctuary',
    category: 'Restoration',
    summary:
      'Christ serves as our High Priest in the true heavenly sanctuary, applying the benefits of His sacrifice and conducting the pre-advent investigative judgment.',
    scriptures: 'Heb. 8:1–5; Dan. 8:14; Rev. 14:6–7',
    slug: 'christs-ministry-in-the-heavenly-sanctuary',
  },
  {
    number: 25,
    title: 'The Second Coming of Christ',
    category: 'Restoration',
    summary:
      'The blessed hope of the church is the literal, personal, visible, and worldwide return of Jesus Christ—at a time unknown to humanity, yet clearly approaching.',
    scriptures: 'Titus 2:13; 1 Thess. 4:13–17; Rev. 1:7',
    slug: 'second-coming-of-christ',
  },
  {
    number: 26,
    title: 'Death and Resurrection',
    category: 'Restoration',
    summary:
      'Death is an unconscious sleep until the resurrection; when Christ returns, the righteous dead will rise immortal, and the living righteous will be transformed to meet Him.',
    scriptures: 'Eccl. 9:5–6; John 5:28–29; 1 Cor. 15:51–54',
    slug: 'death-and-resurrection',
  },
  {
    number: 27,
    title: 'The Millennium and the End of Sin',
    category: 'Restoration',
    summary:
      'During the thousand-year reign in heaven between the two resurrections, the redeemed review God’s justice; afterward, God eliminates sin and evil forever.',
    scriptures: 'Rev. 20:1–15; Jer. 4:23–26; Mal. 4:1–3',
    slug: 'millennium-and-the-end-of-sin',
  },
  {
    number: 28,
    title: 'The New Earth',
    category: 'Restoration',
    summary:
      'God will create a new heaven and a new earth where righteousness dwells forever—an eternal home of joy, peace, learning, and uninterrupted fellowship with God.',
    scriptures: 'Rev. 21–22; Isa. 65:17–25; 2 Pet. 3:13',
    slug: 'new-earth',
  },
];
