export type NicheCategory =
    | 'saude'
    | 'negocios'
    | 'beleza'
    | 'lifestyle'
    | 'educacao'
    | 'tech';

export const NICHE_CATEGORIES: NicheCategory[] = [
    'saude',
    'negocios',
    'beleza',
    'lifestyle',
    'educacao',
    'tech',
];

export interface NicheSample {
    cover: {
        title: string;
        highlight: string[];
    };
    content: {
        title: string;
        body: string;
        highlightBody: string[];
    };
    cta: {
        title: string;
        body: string;
    };
}

export interface NicheSkin {
    id: string;
    category: NicheCategory;
    keywords: string[];
    tag: { pt: string; en: string };
    font: string;
    bodyFont: string;
    fontStyle: '' | 'bold' | '900';
    uppercaseTitle: boolean;
    letterSpacing: number;
    accent: string;
    coverBg: string;
    contentBg: string;
    contentText: string;
    ctaBg: string;
    ctaText: string;
    samplePhoto: string;
    photoPrompt: string;
    sample: { pt: NicheSample; en: NicheSample };
}

export const NICHE_SKINS: NicheSkin[] = [
    {
        id: 'niche-advocacia',
        category: 'negocios',
        keywords: [
            'advocacia',
            'law',
            'advogado',
            'direito',
            'juridico',
            'legal',
        ],
        tag: { pt: 'ADVOCACIA', en: 'LAW' },
        font: 'Playfair Display',
        bodyFont: 'Inter',
        fontStyle: '',
        uppercaseTitle: false,
        letterSpacing: -0.5,
        accent: '#C9A24B',
        coverBg: '#0D1B2A',
        contentBg: '#FFFFFF',
        contentText: '#111827',
        ctaBg: '#C9A24B',
        ctaText: '#0D1B2A',
        samplePhoto: '/images/templates/niche-advocacia.jpg',
        photoPrompt:
            'Photorealistic portrait of a confident Brazilian lawyer in a modern office, wearing a tailored suit, standing against a blurred bookshelf, upper 60 percent of frame, lower third darker empty for headline, natural light, no text no logos no celebrities',
        sample: {
            pt: {
                cover: {
                    title: 'Seus direitos trabalhistas explicados sem juridiquês',
                    highlight: ['direitos trabalhistas', 'juridiquês'],
                },
                content: {
                    title: 'O que a lei garante',
                    body: 'Todo trabalhador tem direitos que muitas vezes são ignorados por falta de informação clara.',
                    highlightBody: ['direitos', 'falta de informação clara'],
                },
                cta: {
                    title: 'Quer aplicar isso hoje mesmo?',
                    body: 'Fale com um especialista e entenda seu caso.',
                },
            },
            en: {
                cover: {
                    title: 'Your labor rights explained without legal jargon',
                    highlight: ['labor rights', 'legal jargon'],
                },
                content: {
                    title: 'What the law guarantees',
                    body: 'Every worker has rights that are often ignored due to lack of clear information.',
                    highlightBody: ['rights', 'clear information'],
                },
                cta: {
                    title: 'Want to apply this today?',
                    body: 'Talk to a specialist and understand your case.',
                },
            },
        },
    },
    {
        id: 'niche-medicina',
        category: 'saude',
        keywords: [
            'medicina',
            'doctor',
            'saude',
            'health',
            'médico',
            'consulta',
        ],
        tag: { pt: 'MEDICINA', en: 'MEDICINE' },
        font: 'Montserrat',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 0,
        accent: '#2A9D8F',
        coverBg: '#1B263B',
        contentBg: '#F8FAFC',
        contentText: '#1E293B',
        ctaBg: '#2A9D8F',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-medicina.jpg',
        photoPrompt:
            'Photorealistic image of a friendly Brazilian doctor in white coat, stethoscope around neck, in a bright clinic, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Como prevenir doenças do coração depois dos 40',
                    highlight: ['prevenir doenças', 'coração'],
                },
                content: {
                    title: 'Check-up anual salva vidas',
                    body: 'Exames simples e regulares identificam riscos antes que virem problemas graves.',
                    highlightBody: ['Exames simples e regulares', 'riscos'],
                },
                cta: {
                    title: 'Agende sua consulta preventiva',
                    body: 'Cuide da sua saúde antes que o corpo cobre.',
                },
            },
            en: {
                cover: {
                    title: 'How to prevent heart disease after 40',
                    highlight: ['prevent heart disease', 'heart'],
                },
                content: {
                    title: 'Annual check-up saves lives',
                    body: 'Simple and regular exams identify risks before they become serious problems.',
                    highlightBody: ['Simple and regular exams', 'risks'],
                },
                cta: {
                    title: 'Schedule your preventive visit',
                    body: 'Take care of your health before your body demands it.',
                },
            },
        },
    },
    {
        id: 'niche-nutricao',
        category: 'saude',
        keywords: [
            'nutricao',
            'nutrition',
            'dieta',
            'diet',
            'alimentação',
            'healthy',
        ],
        tag: { pt: 'NUTRIÇÃO', en: 'NUTRITION' },
        font: 'Poppins',
        bodyFont: 'Nunito',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 0,
        accent: '#E76F51',
        coverBg: '#2D1E16',
        contentBg: '#FFF9F5',
        contentText: '#2D2320',
        ctaBg: '#E76F51',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-nutricao.jpg',
        photoPrompt:
            'Photorealistic image of a nutritionist with fresh fruits and vegetables on a wooden table, bright natural light, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Os 5 erros que sabotam sua dieta sem você perceber',
                    highlight: ['5 erros', 'sabotam sua dieta'],
                },
                content: {
                    title: 'Proteína em todas as refeições',
                    body: 'Distribuir proteína ao longo do dia controla a fome e preserva massa magra.',
                    highlightBody: ['Distribuir proteína', 'controla a fome'],
                },
                cta: {
                    title: 'Quer um plano alimentar sob medida?',
                    body: 'Comece hoje com uma avaliação simples.',
                },
            },
            en: {
                cover: {
                    title: 'The 5 mistakes sabotaging your diet without you noticing',
                    highlight: ['5 mistakes', 'sabotaging your diet'],
                },
                content: {
                    title: 'Protein at every meal',
                    body: 'Distributing protein throughout the day controls hunger and preserves lean mass.',
                    highlightBody: ['Distributing protein', 'controls hunger'],
                },
                cta: {
                    title: 'Want a personalized nutrition plan?',
                    body: 'Start today with a simple assessment.',
                },
            },
        },
    },
    {
        id: 'niche-psicologia',
        category: 'saude',
        keywords: [
            'psicologia',
            'psychology',
            'ansiedade',
            'anxiety',
            'terapia',
            'mental',
        ],
        tag: { pt: 'PSICOLOGIA', en: 'PSYCHOLOGY' },
        font: 'Lora',
        bodyFont: 'Inter',
        fontStyle: '',
        uppercaseTitle: false,
        letterSpacing: 0,
        accent: '#7B6CF0',
        coverBg: '#1D1D2B',
        contentBg: '#F5F3FF',
        contentText: '#1E1B2E',
        ctaBg: '#7B6CF0',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-psicologia.jpg',
        photoPrompt:
            'Photorealistic image of a psychologist in a cozy office with armchair and soft light, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Ansiedade não é frescura, é um sinal do seu corpo',
                    highlight: ['Ansiedade', 'sinal do seu corpo'],
                },
                content: {
                    title: 'Respire antes de reagir',
                    body: 'Técnicas simples de respiração ativam o sistema nervoso parassimpático e reduzem o estresse.',
                    highlightBody: [
                        'Técnicas simples de respiração',
                        'reduzem o estresse',
                    ],
                },
                cta: {
                    title: 'Sua mente também precisa de cuidado',
                    body: 'Agende uma conversa sem julgamentos.',
                },
            },
            en: {
                cover: {
                    title: 'Anxiety is not a dismissal, it is a signal from your body',
                    highlight: ['Anxiety', 'signal from your body'],
                },
                content: {
                    title: 'Breathe before reacting',
                    body: 'Simple breathing techniques activate the parasympathetic nervous system and reduce stress.',
                    highlightBody: [
                        'Simple breathing techniques',
                        'reduce stress',
                    ],
                },
                cta: {
                    title: 'Your mind also needs care',
                    body: 'Schedule a conversation without judgment.',
                },
            },
        },
    },
    {
        id: 'niche-odontologia',
        category: 'saude',
        keywords: [
            'odontologia',
            'dentistry',
            'dente',
            'saúde bucal',
            'sorriso',
        ],
        tag: { pt: 'ODONTOLOGIA', en: 'DENTISTRY' },
        font: 'Raleway',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 1,
        accent: '#06A6D6',
        coverBg: '#0B3C5D',
        contentBg: '#F0F9FF',
        contentText: '#0B3C5D',
        ctaBg: '#06A6D6',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-odontologia.jpg',
        photoPrompt:
            'Photorealistic image of a dentist with patient in modern clinic, bright smile, dental chair, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Clareamento dental caseiro pode destruir seu esmalte',
                    highlight: [
                        'Clareamento dental caseiro',
                        'destruir seu esmalte',
                    ],
                },
                content: {
                    title: 'Escova não faz milagre sozinha',
                    body: 'O fio dental remove placa onde a escova não alcança, prevenindo cáries e gengivite.',
                    highlightBody: [
                        'fio dental',
                        'prevenindo cáries e gengivite',
                    ],
                },
                cta: {
                    title: 'Quer um sorriso saudável de verdade?',
                    body: 'Marque uma avaliação completa.',
                },
            },
            en: {
                cover: {
                    title: 'At-home teeth whitening can destroy your enamel',
                    highlight: [
                        'At-home teeth whitening',
                        'destroy your enamel',
                    ],
                },
                content: {
                    title: 'Toothbrush does not work alone',
                    body: 'Floss removes plaque where the brush cannot reach, preventing cavities and gingivitis.',
                    highlightBody: [
                        'Floss',
                        'preventing cavities and gingivitis',
                    ],
                },
                cta: {
                    title: 'Want a truly healthy smile?',
                    body: 'Schedule a complete evaluation.',
                },
            },
        },
    },
    {
        id: 'niche-fitness',
        category: 'saude',
        keywords: ['fitness', 'academia', 'treino', 'workout', 'musculação'],
        tag: { pt: 'FITNESS', en: 'FITNESS' },
        font: 'Anton',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: -1,
        accent: '#D7FE47',
        coverBg: '#0B0B0B',
        contentBg: '#111111',
        contentText: '#FFFFFF',
        ctaBg: '#D7FE47',
        ctaText: '#0B0B0B',
        samplePhoto: '/images/templates/niche-fitness.jpg',
        photoPrompt:
            'Photorealistic image of athlete training with battle ropes in dark industrial gym, dramatic lighting, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Treinar fofo não gera resultado',
                    highlight: ['Treinar fofo', 'resultado'],
                },
                content: {
                    title: 'Progressão de carga é a chave',
                    body: 'Aumentar o peso ou repetições a cada semana força o músculo a adaptar e crescer.',
                    highlightBody: ['Progressão de carga', 'força o músculo'],
                },
                cta: {
                    title: 'Quer destravar sua evolução?',
                    body: 'Monte um plano de treino baseado em ciência.',
                },
            },
            en: {
                cover: {
                    title: 'Lifting light will not build results',
                    highlight: ['Lifting light', 'results'],
                },
                content: {
                    title: 'Progressive overload is key',
                    body: 'Increasing weight or reps each week forces the muscle to adapt and grow.',
                    highlightBody: [
                        'Progressive overload',
                        'forces the muscle',
                    ],
                },
                cta: {
                    title: 'Want to unlock your progress?',
                    body: 'Build a science-based training plan.',
                },
            },
        },
    },
    {
        id: 'niche-estetica',
        category: 'beleza',
        keywords: [
            'estetica',
            'aesthetics',
            'clínica',
            'tratamento',
            'beleza',
            'skin',
        ],
        tag: { pt: 'ESTÉTICA', en: 'AESTHETICS' },
        font: 'Cormorant Garamond',
        bodyFont: 'Inter',
        fontStyle: '',
        uppercaseTitle: false,
        letterSpacing: 0,
        accent: '#C77DBA',
        coverBg: '#2A1B2E',
        contentBg: '#FFF5FA',
        contentText: '#2A1B2E',
        ctaBg: '#C77DBA',
        ctaText: '#2A1B2E',
        samplePhoto: '/images/templates/niche-estetica.jpg',
        photoPrompt:
            'Photorealistic image of elegant aesthetic clinic interior with treatment bed and soft pink lighting, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Sua pele merece tecnologia, não promessas milagrosas',
                    highlight: ['tecnologia', 'promessas milagrosas'],
                },
                content: {
                    title: 'Bioestimulador de colágeno funciona?',
                    body: 'O procedimento estimula a produção natural de colágeno, devolvendo firmeza ao longo de semanas.',
                    highlightBody: [
                        'Bioestimulador de colágeno',
                        'produção natural de colágeno',
                    ],
                },
                cta: {
                    title: 'Agende uma avaliação de pele',
                    body: 'Descubra o tratamento ideal para o seu caso.',
                },
            },
            en: {
                cover: {
                    title: 'Your skin deserves technology, not miracle promises',
                    highlight: ['technology', 'miracle promises'],
                },
                content: {
                    title: 'Does collagen biostimulator work?',
                    body: 'The procedure stimulates natural collagen production, restoring firmness over weeks.',
                    highlightBody: [
                        'collagen biostimulator',
                        'natural collagen production',
                    ],
                },
                cta: {
                    title: 'Schedule a skin assessment',
                    body: 'Discover the ideal treatment for your case.',
                },
            },
        },
    },
    {
        id: 'niche-cabelo',
        category: 'beleza',
        keywords: ['cabelo', 'hair', 'salão', 'corte', 'cabelereiro', 'beleza'],
        tag: { pt: 'CABELO', en: 'HAIR' },
        font: 'Playfair Display',
        bodyFont: 'Inter',
        fontStyle: '',
        uppercaseTitle: false,
        letterSpacing: 0,
        accent: '#D16C8B',
        coverBg: '#2B1E24',
        contentBg: '#FFF7F9',
        contentText: '#2B1E24',
        ctaBg: '#D16C8B',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-cabelo.jpg',
        photoPrompt:
            'Photorealistic image of hairstylist working on client long healthy hair in bright salon, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Corte em camadas pode dar volume sem perder comprimento',
                    highlight: ['Corte em camadas', 'volume'],
                },
                content: {
                    title: 'Hidratação caseira não substitui o salão',
                    body: 'Produtos profissionais têm ativos de maior concentração e pH adequado para cada fio.',
                    highlightBody: [
                        'Hidratação caseira',
                        'Produtos profissionais',
                    ],
                },
                cta: {
                    title: 'Agende seu horário de transformação',
                    body: 'Traga a referência e confie no especialista.',
                },
            },
            en: {
                cover: {
                    title: 'Layered cut can add volume without losing length',
                    highlight: ['Layered cut', 'volume'],
                },
                content: {
                    title: 'Home hydration does not replace salon',
                    body: 'Professional products have higher concentration actives and proper pH for each hair strand.',
                    highlightBody: ['Home hydration', 'Professional products'],
                },
                cta: {
                    title: 'Schedule your transformation',
                    body: 'Bring a reference and trust the expert.',
                },
            },
        },
    },
    {
        id: 'niche-moda',
        category: 'beleza',
        keywords: ['moda', 'fashion', 'joias', 'jewelry', 'estilo', 'look'],
        tag: { pt: 'MODA', en: 'FASHION' },
        font: 'DM Serif Display',
        bodyFont: 'Inter',
        fontStyle: '',
        uppercaseTitle: false,
        letterSpacing: 0,
        accent: '#B8860B',
        coverBg: '#1C1917',
        contentBg: '#FFFDF8',
        contentText: '#1C1917',
        ctaBg: '#B8860B',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-moda.jpg',
        photoPrompt:
            'Photorealistic image of stylish Brazilian woman wearing minimal gold jewelry, beige background, editorial fashion photo, upper 60 percent of frame, lower third dark empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Joias minimalistas que elevam qualquer look',
                    highlight: ['Joias minimalistas', 'elevam qualquer look'],
                },
                content: {
                    title: 'Menos é mais no acessório',
                    body: 'Uma peça delicada no pescoço ou pulso transmite elegância sem competir com a roupa.',
                    highlightBody: ['peça delicada', 'elegância sem competir'],
                },
                cta: {
                    title: 'Quer montar um acervo atemporal?',
                    body: 'Conheça a coleção que combina com você.',
                },
            },
            en: {
                cover: {
                    title: 'Minimalist jewelry that elevates any look',
                    highlight: ['Minimalist jewelry', 'elevates any look'],
                },
                content: {
                    title: 'Less is more in accessories',
                    body: 'A delicate piece on neck or wrist conveys elegance without competing with the outfit.',
                    highlightBody: [
                        'delicate piece',
                        'elegance without competing',
                    ],
                },
                cta: {
                    title: 'Want to build a timeless collection?',
                    body: 'Discover the collection that matches you.',
                },
            },
        },
    },
    {
        id: 'niche-imobiliaria',
        category: 'negocios',
        keywords: [
            'imobiliaria',
            'real estate',
            'imóveis',
            'casa',
            'apartamento',
            'venda',
        ],
        tag: { pt: 'IMOBILIÁRIA', en: 'REAL ESTATE' },
        font: 'Archivo',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: -0.5,
        accent: '#E8A33D',
        coverBg: '#1F2937',
        contentBg: '#F9FAFB',
        contentText: '#111827',
        ctaBg: '#E8A33D',
        ctaText: '#1F2937',
        samplePhoto: '/images/templates/niche-imobiliaria.jpg',
        photoPrompt:
            'Photorealistic exterior of a modern Brazilian house with pool at dusk, architectural photo, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Comprar ou alugar? Como decidir sem perder dinheiro',
                    highlight: ['Comprar ou alugar', 'perder dinheiro'],
                },
                content: {
                    title: 'Localização é o ativo principal',
                    body: 'Um imóvel bem localizado valoriza mesmo em cenários de crise e garante liquidez.',
                    highlightBody: [
                        'Localização',
                        'valoriza mesmo em cenários de crise',
                    ],
                },
                cta: {
                    title: 'Converse com um especialista',
                    body: 'Avalie seu perfil e encontre o imóvel certo.',
                },
            },
            en: {
                cover: {
                    title: 'Buy or rent? How to decide without losing money',
                    highlight: ['Buy or rent', 'losing money'],
                },
                content: {
                    title: 'Location is the main asset',
                    body: 'A well-located property appreciates even in crisis scenarios and ensures liquidity.',
                    highlightBody: ['Location', 'appreciates even in crisis'],
                },
                cta: {
                    title: 'Talk to a specialist',
                    body: 'Assess your profile and find the right property.',
                },
            },
        },
    },
    {
        id: 'niche-financas',
        category: 'negocios',
        keywords: [
            'financas',
            'finance',
            'dinheiro',
            'investimentos',
            'renda',
            'economia',
        ],
        tag: { pt: 'FINANÇAS', en: 'FINANCE' },
        font: 'Inter',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 0,
        accent: '#2E8B57',
        coverBg: '#0D1F14',
        contentBg: '#F5FFF8',
        contentText: '#0D1F14',
        ctaBg: '#2E8B57',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-financas.jpg',
        photoPrompt:
            'Photorealistic image of person calculating finances with calculator and charts on desk, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Pare de parcelar tudo e aprenda a juntar dinheiro',
                    highlight: ['parcelar tudo', 'juntar dinheiro'],
                },
                content: {
                    title: 'Juros compostos trabalham para você',
                    body: 'Investir pequenos valores mensalmente desde cedo gera um patrimônio surpreendente no longo prazo.',
                    highlightBody: [
                        'Juros compostos',
                        'pequenos valores mensalmente',
                    ],
                },
                cta: {
                    title: 'Quer sair do zero?',
                    body: 'Monte uma planilha simples e comece hoje.',
                },
            },
            en: {
                cover: {
                    title: 'Stop installment everything and learn to save money',
                    highlight: ['installment everything', 'save money'],
                },
                content: {
                    title: 'Compound interest works for you',
                    body: 'Investing small monthly amounts from an early age creates surprising long-term wealth.',
                    highlightBody: [
                        'Compound interest',
                        'small monthly amounts',
                    ],
                },
                cta: {
                    title: 'Want to escape zero?',
                    body: 'Set up a simple spreadsheet and start today.',
                },
            },
        },
    },
    {
        id: 'niche-marketing',
        category: 'negocios',
        keywords: [
            'marketing',
            'digital marketing',
            'mídia',
            'instagram',
            'vendas',
            'estratégia',
        ],
        tag: { pt: 'MARKETING', en: 'MARKETING' },
        font: 'Poppins',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 0,
        accent: '#F59E0B',
        coverBg: '#111827',
        contentBg: '#FFFFFF',
        contentText: '#111827',
        ctaBg: '#F59E0B',
        ctaText: '#111827',
        samplePhoto: '/images/templates/niche-marketing.jpg',
        photoPrompt:
            'Photorealistic image of marketing professional analyzing social media dashboard on laptop in modern office, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Postar todo dia não é estratégia, é cansaço',
                    highlight: ['Postar todo dia', 'estratégia'],
                },
                content: {
                    title: 'Conteúdo que vende não é o que mais aparece',
                    body: 'Uma oferta clara para o público certo converte mais do que volume de publicações.',
                    highlightBody: ['oferta clara', 'público certo'],
                },
                cta: {
                    title: 'Quer mais clientes com menos esforço?',
                    body: 'Estruture um funil simples de conteúdo.',
                },
            },
            en: {
                cover: {
                    title: 'Posting daily is not strategy, it is exhaustion',
                    highlight: ['Posting daily', 'strategy'],
                },
                content: {
                    title: 'Content that sells is not the most frequent',
                    body: 'A clear offer for the right audience converts more than volume of posts.',
                    highlightBody: ['clear offer', 'right audience'],
                },
                cta: {
                    title: 'Want more clients with less effort?',
                    body: 'Structure a simple content funnel.',
                },
            },
        },
    },
    {
        id: 'niche-empreendedorismo',
        category: 'negocios',
        keywords: [
            'empreendedorismo',
            'entrepreneur',
            'negócio',
            'empresa',
            'startup',
            'mindset',
        ],
        tag: { pt: 'EMPREENDEDORISMO', en: 'ENTREPRENEURSHIP' },
        font: 'Montserrat',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 0,
        accent: '#8B5CF6',
        coverBg: '#1E1B4B',
        contentBg: '#F8F7FF',
        contentText: '#1E1B4B',
        ctaBg: '#8B5CF6',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-empreendedorismo.jpg',
        photoPrompt:
            'Photorealistic image of startup founder working on laptop in minimalist office with whiteboard, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'O que ninguém te conta sobre abrir um negócio',
                    highlight: ['ninguém te conta', 'abrir um negócio'],
                },
                content: {
                    title: 'Comece pequeno e valide rápido',
                    body: 'Teste sua ideia com clientes reais antes de investir tempo e dinheiro em estrutura.',
                    highlightBody: ['valide rápido', 'clientes reais'],
                },
                cta: {
                    title: 'Pronto para tirar a ideia do papel?',
                    body: 'Dê o primeiro passo com um plano enxuto.',
                },
            },
            en: {
                cover: {
                    title: 'What nobody tells you about starting a business',
                    highlight: ['nobody tells you', 'starting a business'],
                },
                content: {
                    title: 'Start small and validate fast',
                    body: 'Test your idea with real customers before investing time and money in structure.',
                    highlightBody: ['validate fast', 'real customers'],
                },
                cta: {
                    title: 'Ready to get your idea off paper?',
                    body: 'Take the first step with a lean plan.',
                },
            },
        },
    },
    {
        id: 'niche-vendas',
        category: 'negocios',
        keywords: [
            'vendas',
            'sales',
            'vendedor',
            'negociação',
            'persuasão',
            'cliente',
        ],
        tag: { pt: 'VENDAS', en: 'SALES' },
        font: 'Oswald',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: -1,
        accent: '#EF4444',
        coverBg: '#1F1F1F',
        contentBg: '#FFFFFF',
        contentText: '#1F1F1F',
        ctaBg: '#EF4444',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-vendas.jpg',
        photoPrompt:
            'Photorealistic image of salesperson shaking hands with client in office, warm natural light, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Vender não é convencer, é entender o cliente',
                    highlight: ['convencer', 'entender o cliente'],
                },
                content: {
                    title: 'Faça descobertas, não discursos',
                    body: 'Perguntas abertas revelam dores reais e criam conexão mais forte que argumentos decorados.',
                    highlightBody: ['Perguntas abertas', 'dores reais'],
                },
                cta: {
                    title: 'Quer vender mais sem ser insistente?',
                    body: 'Aplique a técnica de consultoria.',
                },
            },
            en: {
                cover: {
                    title: 'Selling is not convincing, it is understanding the client',
                    highlight: ['convincing', 'understanding the client'],
                },
                content: {
                    title: 'Make discoveries, not speeches',
                    body: 'Open questions reveal real pain points and create stronger connection than rehearsed arguments.',
                    highlightBody: ['Open questions', 'real pain points'],
                },
                cta: {
                    title: 'Want to sell more without being pushy?',
                    body: 'Apply the consultative approach.',
                },
            },
        },
    },
    {
        id: 'niche-educacao',
        category: 'educacao',
        keywords: [
            'educacao',
            'education',
            'professor',
            'aula',
            'ensino',
            'curso',
        ],
        tag: { pt: 'EDUCAÇÃO', en: 'EDUCATION' },
        font: 'Lato',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 0,
        accent: '#3B82F6',
        coverBg: '#0F172A',
        contentBg: '#F0F7FF',
        contentText: '#0F172A',
        ctaBg: '#3B82F6',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-educacao.jpg',
        photoPrompt:
            'Photorealistic image of teacher in classroom with engaged adult students, bright modern space, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Ensinar é a forma mais rápida de aprender de verdade',
                    highlight: ['Ensinar', 'aprender de verdade'],
                },
                content: {
                    title: 'Planejamento de aula muda tudo',
                    body: 'Uma sequência didática clara mantém o aluno ativo e reduz a evasão em cursos.',
                    highlightBody: [
                        'sequência didática clara',
                        'mantém o aluno ativo',
                    ],
                },
                cta: {
                    title: 'Quer criar aulas que prendem?',
                    body: 'Baixe o guia de planejamento.',
                },
            },
            en: {
                cover: {
                    title: 'Teaching is the fastest way to truly learn',
                    highlight: ['Teaching', 'truly learn'],
                },
                content: {
                    title: 'Lesson planning changes everything',
                    body: 'A clear didactic sequence keeps students engaged and reduces dropout in courses.',
                    highlightBody: [
                        'didactic sequence',
                        'keeps students engaged',
                    ],
                },
                cta: {
                    title: 'Want to create classes that stick?',
                    body: 'Download the planning guide.',
                },
            },
        },
    },
    {
        id: 'niche-idiomas',
        category: 'educacao',
        keywords: [
            'idiomas',
            'languages',
            'inglês',
            'espanhol',
            'aprender',
            'teacher',
        ],
        tag: { pt: 'IDIOMAS', en: 'LANGUAGES' },
        font: 'Poppins',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 0,
        accent: '#F97316',
        coverBg: '#1E293B',
        contentBg: '#FFF7ED',
        contentText: '#1E293B',
        ctaBg: '#F97316',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-idiomas.jpg',
        photoPrompt:
            'Photorealistic image of language teacher with flags and books in a cozy classroom, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Você não precisa morar fora para aprender inglês',
                    highlight: ['morar fora', 'aprender inglês'],
                },
                content: {
                    title: 'Consistência vence intensidade',
                    body: 'Estudar 30 minutos por dia com método ativo traz mais fluência que maratonas esporádicas.',
                    highlightBody: ['30 minutos por dia', 'fluência'],
                },
                cta: {
                    title: 'Quer destravar sua conversação?',
                    body: 'Agende uma aula experimental.',
                },
            },
            en: {
                cover: {
                    title: 'You do not need to live abroad to learn English',
                    highlight: ['live abroad', 'learn English'],
                },
                content: {
                    title: 'Consistency beats intensity',
                    body: 'Studying 30 minutes daily with active method brings more fluency than sporadic marathons.',
                    highlightBody: ['30 minutes daily', 'fluency'],
                },
                cta: {
                    title: 'Want to unlock your speaking?',
                    body: 'Schedule a trial lesson.',
                },
            },
        },
    },
    {
        id: 'niche-ia',
        category: 'tech',
        keywords: [
            'ia',
            'inteligência artificial',
            'tech',
            'ai',
            'automação',
            'chatgpt',
        ],
        tag: { pt: 'IA', en: 'AI' },
        font: 'Space Grotesk',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: -0.5,
        accent: '#00E5FF',
        coverBg: '#001219',
        contentBg: '#0B1D26',
        contentText: '#E0F7FA',
        ctaBg: '#00E5FF',
        ctaText: '#001219',
        samplePhoto: '/images/templates/niche-ia.jpg',
        photoPrompt:
            'Photorealistic futuristic image of artificial intelligence with neural network visualization, dark background, upper 60 percent of frame, lower third darker empty, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'IA não vai roubar seu emprego, mas quem usa IA vai',
                    highlight: ['IA', 'quem usa IA'],
                },
                content: {
                    title: 'Automatize tarefas repetitivas',
                    body: 'Ferramentas de IA assumem relatórios e e-mails, liberando seu tempo para decisões estratégicas.',
                    highlightBody: ['Ferramentas de IA', 'liberando seu tempo'],
                },
                cta: {
                    title: 'Quer implementar IA no seu negócio?',
                    body: 'Comece com um diagnóstico rápido.',
                },
            },
            en: {
                cover: {
                    title: 'AI will not take your job, but someone using AI will',
                    highlight: ['AI', 'using AI'],
                },
                content: {
                    title: 'Automate repetitive tasks',
                    body: 'AI tools handle reports and emails, freeing your time for strategic decisions.',
                    highlightBody: ['AI tools', 'freeing your time'],
                },
                cta: {
                    title: 'Want to implement AI in your business?',
                    body: 'Start with a quick diagnosis.',
                },
            },
        },
    },
    {
        id: 'niche-gastronomia',
        category: 'lifestyle',
        keywords: [
            'gastronomia',
            'food',
            'restaurante',
            'receita',
            'chef',
            'culinária',
        ],
        tag: { pt: 'GASTRONOMIA', en: 'GASTRONOMY' },
        font: 'Fraunces',
        bodyFont: 'Inter',
        fontStyle: '',
        uppercaseTitle: false,
        letterSpacing: 0,
        accent: '#D97706',
        coverBg: '#1C1311',
        contentBg: '#FFF9F3',
        contentText: '#1C1311',
        ctaBg: '#D97706',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-gastronomia.jpg',
        photoPrompt:
            'Photorealistic image of gourmet dish being prepared by chef in restaurant kitchen, warm light, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'O segredo do restaurante não está na receita, está no método',
                    highlight: ['segredo', 'método'],
                },
                content: {
                    title: 'Mise en place é a base',
                    body: 'Organizar ingredientes antes de cozinhar reduz erros e acelera a execução dos pratos.',
                    highlightBody: ['Mise en place', 'Organizar ingredientes'],
                },
                cta: {
                    title: 'Quer cozinhar como chef?',
                    body: 'Assista à aula gratuita.',
                },
            },
            en: {
                cover: {
                    title: 'The restaurant secret is not the recipe, it is the method',
                    highlight: ['secret', 'method'],
                },
                content: {
                    title: 'Mise en place is the foundation',
                    body: 'Organizing ingredients before cooking reduces errors and speeds up dish execution.',
                    highlightBody: ['Mise en place', 'Organizing ingredients'],
                },
                cta: {
                    title: 'Want to cook like a chef?',
                    body: 'Watch the free class.',
                },
            },
        },
    },
    {
        id: 'niche-pets',
        category: 'saude',
        keywords: ['pets', 'veterinário', 'cachorro', 'gato', 'pet', 'animal'],
        tag: { pt: 'PETS', en: 'PETS' },
        font: 'Nunito',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 0,
        accent: '#F43F5E',
        coverBg: '#2D1B1B',
        contentBg: '#FFF5F5',
        contentText: '#2D1B1B',
        ctaBg: '#F43F5E',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-pets.jpg',
        photoPrompt:
            'Photorealistic image of veterinarian examining a happy dog in clinic, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Seu pet não fala, mas o corpo dele mostra sinais',
                    highlight: ['pet não fala', 'sinais'],
                },
                content: {
                    title: 'Vacinação em dia salva vidas',
                    body: 'A vacinação previne doenças graves e transmissíveis, mantendo seu pet saudável e protegido.',
                    highlightBody: [
                        'Vacinação em dia',
                        'prevenir doenças graves',
                    ],
                },
                cta: {
                    title: 'Seu melhor amigo merece cuidado',
                    body: 'Agende uma consulta preventiva.',
                },
            },
            en: {
                cover: {
                    title: 'Your pet cannot speak, but its body shows signs',
                    highlight: ['pet cannot speak', 'signs'],
                },
                content: {
                    title: 'Up-to-date vaccination saves lives',
                    body: 'Vaccination prevents serious and contagious diseases, keeping your pet healthy and protected.',
                    highlightBody: [
                        'Up-to-date vaccination',
                        'prevent serious diseases',
                    ],
                },
                cta: {
                    title: 'Your best friend deserves care',
                    body: 'Schedule a preventive visit.',
                },
            },
        },
    },
    {
        id: 'niche-turismo',
        category: 'lifestyle',
        keywords: [
            'turismo',
            'travel',
            'viagem',
            'destino',
            'roteiro',
            'viajar',
        ],
        tag: { pt: 'TURISMO', en: 'TRAVEL' },
        font: 'Montserrat',
        bodyFont: 'Inter',
        fontStyle: 'bold',
        uppercaseTitle: true,
        letterSpacing: 0,
        accent: '#06B6D4',
        coverBg: '#0C4A6E',
        contentBg: '#F0F9FF',
        contentText: '#0C4A6E',
        ctaBg: '#06B6D4',
        ctaText: '#FFFFFF',
        samplePhoto: '/images/templates/niche-turismo.jpg',
        photoPrompt:
            'Photorealistic image of Brazilian beach with turquoise water and palm trees, travel photography, upper 60 percent of frame, lower third darker empty for headline, no text no logos',
        sample: {
            pt: {
                cover: {
                    title: 'Como viajar barato sem abrir mão do conforto',
                    highlight: ['viajar barato', 'conforto'],
                },
                content: {
                    title: 'Roteiro flexível economiza dinheiro',
                    body: 'Reservar hospedagem com cancelamento grátis permite ajustar datas conforme promoções de passagem.',
                    highlightBody: [
                        'Reservar hospedagem',
                        'promoções de passagem',
                    ],
                },
                cta: {
                    title: 'Quer montar sua próxima viagem?',
                    body: 'Planeje com um especialista.',
                },
            },
            en: {
                cover: {
                    title: 'How to travel cheap without sacrificing comfort',
                    highlight: ['travel cheap', 'comfort'],
                },
                content: {
                    title: 'Flexible itinerary saves money',
                    body: 'Booking accommodation with free cancellation allows adjusting dates according to flight deals.',
                    highlightBody: ['Flexible itinerary', 'flight deals'],
                },
                cta: {
                    title: 'Want to plan your next trip?',
                    body: 'Plan with a specialist.',
                },
            },
        },
    },
];

export const NICHE_TEMPLATE_IDS: string[] = NICHE_SKINS.map((skin) => skin.id);

export function isNicheTemplateId(id: string | null | undefined): boolean {
    return Boolean(id && id.startsWith('niche-'));
}

export function getNicheSkin(
    id: string | null | undefined,
): NicheSkin | undefined {
    if (!id) {
        return undefined;
    }

    return NICHE_SKINS.find((skin) => skin.id === id);
}
