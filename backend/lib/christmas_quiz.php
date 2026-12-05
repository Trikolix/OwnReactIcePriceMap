<?php

function getChristmasQuizQuestionPool(): array
{
    $questions = [
        [
            'id' => 'q01',
            'category' => 'Eis-Wissen',
            'question' => 'Welches europäische Land isst laut Statistik pro Kopf am meisten Speiseeis – ausgerechnet trotz langer, kalter Winter?',
            'options' => ['Italien', 'Finnland', 'Spanien', 'Griechenland'],
            'correct_index' => 1,
            'fun_fact' => 'In Finnland werden rund 13 bis 14 Liter Eis pro Kopf und Jahr gegessen – oft drinnen in gemütlich geheizten Wohnzimmern.',
        ],
        [
            'id' => 'q02',
            'category' => 'Eis-Wissen',
            'question' => 'Warum wird beim traditionellen Eisbereiten mit Crushed Ice oft Speisesalz in das äußere Eisbad gestreut?',
            'options' => [
                'Damit die Eismasse salziger schmeckt',
                'Salz senkt den Gefrierpunkt des Wassers auf bis zu -21 °C',
                'Salz verhindert das Rosten der Metallschüssel',
                'Damit die Sahne schneller steif wird',
            ],
            'correct_index' => 1,
            'fun_fact' => 'Durch die Gefrierpunktserniedrigung entsteht eine eiskalte Sole, die der inneren Eismasse viel schneller Wärme entzieht.',
        ],
        [
            'id' => 'q03',
            'category' => 'Winter & Natur',
            'question' => 'Welches bekannte Weihnachtstier behält im Dezember als einziges geschlechtsreifes Tier beider Geschlechter sein Geweih – sodass beim Schlitten des Weihnachtsmanns wohl viele Weibchen ziehen?',
            'options' => ['Elch', 'Rothirsch', 'Rentier', 'Damhirsch'],
            'correct_index' => 2,
            'fun_fact' => 'Rentierbullen werfen ihr Geweih meist schon im Spätherbst nach der Brunft ab, während weibliche Rentiere ihres bis ins Frühjahr behalten.',
        ],
        [
            'id' => 'q04',
            'category' => 'Eis-Geschichte',
            'question' => 'In welcher deutschen Stadt wurde 1969 von Dario Fontanella das beliebte Spaghettieis erfunden?',
            'options' => ['München', 'Mannheim', 'Köln', 'Hamburg'],
            'correct_index' => 1,
            'fun_fact' => 'Dario Fontanella drückte Vanilleeis durch eine Spätzlepresse, nahm Erdbeersoße als „Tomatensoße“ und weiße Schokoraspel als „Parmesan“.',
        ],
        [
            'id' => 'q05',
            'category' => 'Weihnachtstradition',
            'question' => 'Welcher Klassiker unter den Wintergewürzen stammt eigentlich aus der getrockneten Innenrinde eines immergrünen Baumes?',
            'options' => ['Muskatnuss', 'Kardamom', 'Zimt', 'Nelke'],
            'correct_index' => 2,
            'fun_fact' => 'Beim Trocknen rollt sich die dünne Innenrinde des Zimtbaums von selbst zu den typischen Zimtstangen zusammen.',
        ],
        [
            'id' => 'q06',
            'category' => 'Eis-Wissen',
            'question' => 'Was unterscheidet klassisches italienisches Gelato hauptsächlich von amerikanischer Ice Cream?',
            'options' => [
                'Gelato wird ohne Zucker hergestellt',
                'Gelato enthält weniger Luftaufschlag und wird etwas wärmer serviert',
                'Gelato darf nur aus Wasser und Fruchtsaft bestehen',
                'Gelato wird immer frittiert',
            ],
            'correct_index' => 1,
            'fun_fact' => 'Durch langsameres Rühren hat Gelato weniger Luftanteil (Overrun) und schmeckt dadurch intensiver und cremiger.',
        ],
        [
            'id' => 'q07',
            'category' => 'Winter & Natur',
            'question' => 'Wie viele Grund-Symmetrieachsen bzw. „Arme“ besitzt eine typische, unbeschädigte Schneeflocke?',
            'options' => ['Vier', 'Fünf', 'Sechs', 'Acht'],
            'correct_index' => 2,
            'fun_fact' => 'Die sechseckige Symmetrie entsteht direkt durch die Molekülstruktur von gefrorenem Wasser.',
        ],
        [
            'id' => 'q08',
            'category' => 'Eis-Geschichte',
            'question' => 'Bei welchem berühmten Ereignis 1904 soll die essbare Eiswaffel (Ice Cream Cone) ihren großen Durchbruch erlebt haben?',
            'options' => [
                'Weltausstellung in St. Louis',
                'Olympische Spiele in Athen',
                'Eröffnung des Eiffelturms',
                'Münchner Oktoberfest',
            ],
            'correct_index' => 0,
            'fun_fact' => 'Als einem Eisverkäufer die Papierschälchen ausgingen, rollte ein benachbarter Waffelbäcker seine heißen Waffeln zu Tüten.',
        ],
        [
            'id' => 'q09',
            'category' => 'Weihnachtstradition',
            'question' => 'Was versteckt man in Dänemark traditionell im weihnachtlichen Mandel-Milchreis („Risalamande“)?',
            'options' => ['Eine Schokoladenmünze', 'Eine einzige ganze geschälte Mandel', 'Eine Zimtstange', 'Ein Stück Marzipan'],
            'correct_index' => 1,
            'fun_fact' => 'Wer die ganze Mandel in seiner Portion findet, bekommt ein kleines „Mandelgeschenk“ – und versteckt sie oft lange im Mund, um alle rätseln zu lassen.',
        ],
        [
            'id' => 'q10',
            'category' => 'Eis-Wissen',
            'question' => 'Welches Dessert vereint eiskaltes Speiseeis im Inneren mit heißem, abgeflämmtem Baiser außen herum?',
            'options' => ['Tiramisu', 'Baked Alaska (Omelette Surprise)', 'Panna Cotta', 'Crème Brûlée'],
            'correct_index' => 1,
            'fun_fact' => 'Der geschlagene Eischnee enthält viele winzige Luftbläschen und isoliert das Eis beim kurzen Überbacken wie eine Winterjacke.',
        ],
        [
            'id' => 'q11',
            'category' => 'Eis-Wissen',
            'question' => 'Aus welcher Pflanzenfamilie stammen echte Vanilleschoten, die viele Winter- und Eisdesserts verfeinern?',
            'options' => ['Liliengewächse', 'Orchideen', 'Nachtschattengewächse', 'Korbblütler'],
            'correct_index' => 1,
            'fun_fact' => 'Die Gewürzvanille ist die einzige Orchideenart, die weltweit im großen Stil als Nutzpflanze angebaut wird.',
        ],
        [
            'id' => 'q12',
            'category' => 'Eis-Geschichte',
            'question' => 'Aus welcher norditalienischen Stadt stammt die berühmte Eissorte Stracciatella (Milcheis mit feinen Schokofäden)?',
            'options' => ['Rom', 'Neapel', 'Bergamo', 'Venedig'],
            'correct_index' => 2,
            'fun_fact' => 'Enrico Panattoni erfand sie 1961 im Ristorante La Marianna in Bergamo – inspiriert von der römischen Suppe mit verrührtem Ei („stracciatella“).',
        ],
        [
            'id' => 'q13',
            'category' => 'Weihnachtstradition',
            'question' => 'Warum wird in den USA am Weihnachtsabend oft ein Teller Kekse und ein Glas Milch bereitgestellt?',
            'options' => [
                'Als Dankeschön für den Postboten',
                'Als Stärkung für den Weihnachtsmann auf seiner langen Nachtschicht',
                'Für die Nachbarskinder am nächsten Morgen',
                'Als Dekoration für den Kaminsims',
            ],
            'correct_index' => 1,
            'fun_fact' => 'In Großbritannien und Australien stehen dafür oft Mince Pies, und für die Rentiere werden Möhren dazugelegt.',
        ],
        [
            'id' => 'q14',
            'category' => 'Eis-Wissen',
            'question' => 'Was löst den sogenannten „Hirnfrost“ (Brain Freeze) aus, wenn man zu schnell sehr kaltes Eis isst?',
            'options' => [
                'Das Gehirn kühlt tatsächlich um mehrere Grad ab',
                'Blutgefäße am Gaumen ziehen sich durch die Kälte schlagartig zusammen und weiten sich wieder',
                'Die Zungenspitze friert kurzzeitig fest',
                'Zucker gelangt zu schnell ins Blut',
            ],
            'correct_index' => 1,
            'fun_fact' => 'Drückt man die warme Zunge fest an den Gaumen, verschwindet das Kälteziehen meist schon nach wenigen Sekunden.',
        ],
        [
            'id' => 'q15',
            'category' => 'Winter & Natur',
            'question' => 'Wie heißt das Phänomen jenseits des Polarkreises, bei dem die Sonne im Hochwinter mindestens 24 Stunden lang nicht über den Horizont steigt?',
            'options' => ['Polarnacht', 'Sommersonnenwende', 'Äquinoktium', 'Eiszeit'],
            'correct_index' => 0,
            'fun_fact' => 'Selbst während der Polarnacht ist es mittags nicht stockdunkel – Schnee und Dämmerungsblau („Kaamos“) sorgen für ein magisches Licht.',
        ],
        [
            'id' => 'q16',
            'category' => 'Eis-Wissen',
            'question' => 'Welcher bekannte italienische Eiskaffee-Klassiker besteht im Kern aus einer Kugel Vanilleeis, übergossen mit heißem Espresso?',
            'options' => ['Caffè Freddo', 'Affogato al caffè', 'Granita Siciliana', 'Semifreddo'],
            'correct_index' => 1,
            'fun_fact' => '„Affogato“ bedeutet wörtlich „ertrunken“ – das kalte Eis „ertrinkt“ im frisch gebrühten heißen Espresso.',
        ],
        [
            'id' => 'q17',
            'category' => 'Weihnachtstradition',
            'question' => 'Welche bekannte Weihnachtsfigur aus dem Alpenraum begleitet traditionell den heiligen Nikolaus am 5. und 6. Dezember?',
            'options' => ['Krampus', 'Osterhase', 'Klabautermann', 'Sandmann'],
            'correct_index' => 0,
            'fun_fact' => 'In vielen Regionen Österreichs und Bayerns gibt es Anfang Dezember große Krampusläufe mit kunstvoll geschnitzten Holzmasken.',
        ],
        [
            'id' => 'q18',
            'category' => 'Eis-Wissen',
            'question' => 'Welche drei Eissorten bilden traditionell das klassische deutsche „Fürst-Pückler-Eis“?',
            'options' => [
                'Zitrone, Pistazie und Stracciatella',
                'Schokolade, Vanille und Erdbeere',
                'Haselnuss, Mango und Joghurt',
                'Karamell, Walnuss und Blaubeere',
            ],
            'correct_index' => 1,
            'fun_fact' => 'International kennt man diese Dreier-Kombination meist als „Neapolitan Ice Cream“ – benannt nach Einwanderern aus Neapel.',
        ],
        [
            'id' => 'q19',
            'category' => 'Winter & Natur',
            'question' => 'Warum tanzen über dem hohen Norden im Winter oft bunte Polarlichter (Aurora Borealis) über den Himmel?',
            'options' => [
                'Wegen der Reflexion des Vollmonds auf Gletschern',
                'Geladene Teilchen des Sonnenwinds treffen in der oberen Atmosphäre auf Luftmoleküle',
                'Durch unterirdische Vulkane unter dem Schnee',
                'Durch gefrorene Wassertropfen am Horizont',
            ],
            'correct_index' => 1,
            'fun_fact' => 'Sauerstoffatome in rund 100 Kilometern Höhe lassen dabei meist das typische leuchtende Grün entstehen.',
        ],
        [
            'id' => 'q20',
            'category' => 'Eis-Wissen',
            'question' => 'Was kennzeichnet ein klassisches Frucht-Sorbet im Vergleich zu Milcheis?',
            'options' => [
                'Es enthält mindestens 30 % Sahne',
                'Es wird ohne Milchprodukte und ohne Eiweiß hergestellt (Basis: Frucht, Wasser, Zucker)',
                'Es wird immer bei +10 °C gelagert',
                'Es besteht ausschließlich aus gefrorener Milch',
            ],
            'correct_index' => 1,
            'fun_fact' => 'Deshalb sind klassische Fruchtsorbets meist von Natur aus laktosefrei und oft auch vegan.',
        ],
        [
            'id' => 'q21',
            'category' => 'Weihnachtstradition',
            'question' => 'Welches Gebäck symbolisiert mit seiner weißen Puderzucker-Schicht traditionell das in weiße Tücher gewickelte Christkind?',
            'options' => ['Zimtsterne', 'Dresdner Christstollen', 'Vanillekipferl', 'Spekulatius'],
            'correct_index' => 1,
            'fun_fact' => 'Schon im 15. Jahrhundert wurde der Stollen urkundlich als Weihnachtsgebäck erwähnt – damals in der Adventsfastenzeit noch ohne Butter.',
        ],
        [
            'id' => 'q22',
            'category' => 'Eis-Wissen',
            'question' => 'Bei welcher Temperatur wird Speiseeis in einer Eisdiele in der Vitrine typischerweise portioniert?',
            'options' => ['0 °C bis +2 °C', '-12 °C bis -15 °C', '-40 °C', '+5 °C'],
            'correct_index' => 1,
            'fun_fact' => 'Bei etwa -12 °C bis -14 °C bleibt das Eis formbar und cremig für die Portionierkelle, ohne steinhart zu werden.',
        ],
        [
            'id' => 'q23',
            'category' => 'Winter & Natur',
            'question' => 'Welcher Stoff aus der Natur hilft winterharten Fröschen oder Insekten, nicht innerlich zu erfrieren – ein Prinzip, das man auch beim Eis-Zucker kennt?',
            'options' => ['Natürliche Zucker oder Glycerin als Frostschutz', 'Eisenpulver', 'Kochsalz im Blut', 'Koffein'],
            'correct_index' => 0,
            'fun_fact' => 'Auch in Speiseeis bestimmt die Zuckermenge maßgeblich mit, wie weich und streichfähig die Eismasse bei Minusgraden bleibt.',
        ],
        [
            'id' => 'q24',
            'category' => 'Weihnachtstradition',
            'question' => 'Aus welcher Zutat besteht echtes Lübecker Marzipan hauptsächlich neben Zucker?',
            'options' => ['Haselnüsse', 'Süße Mandeln', 'Walnüsse', 'Pistazien'],
            'correct_index' => 1,
            'fun_fact' => 'Hochwertiges Marzipan enthält mindestens 50 % Mandelmasse und höchstens 50 % Zucker – Edelmarzipan sogar noch mehr Mandeln.',
        ],
        [
            'id' => 'q25',
            'category' => 'Eis-Geschichte',
            'question' => 'Welcher italienische Eismacher soll im 16. Jahrhundert am Hof der Medici in Florenz frühe Vorläufer unseres modernen Milcheises kreiert haben?',
            'options' => ['Bernardo Buontalenti', 'Marco Polo', 'Leonardo da Vinci', 'Galileo Galilei'],
            'correct_index' => 0,
            'fun_fact' => 'In Florenz erinnert bis heute die berühmte Sorte „Crema Buontalenti“ aus Sahne, Milch, Ei und Zucker an ihn.',
        ],
        [
            'id' => 'q26',
            'category' => 'Weihnachtstradition',
            'question' => 'Woher stammt der Name des klassischen Weihnachtsgebäcks „Spekulatius“ vermutlich am ehesten?',
            'options' => [
                'Vom lateinischen „speculum“ (Spiegel) wegen der spiegelverkehrten Holzmodel',
                'Von „Speck“ als alter Geheimzutat',
                'Vom Sternbild des Orion',
                'Von einem italienischen Eisbecher',
            ],
            'correct_index' => 0,
            'fun_fact' => 'Der Teig wird in geschnitzte Holzformen gedrückt, sodass auf dem fertigen Keks ein erhabenes Relief wie ein Spiegelbild entsteht.',
        ],
        [
            'id' => 'q27',
            'category' => 'Eis-Wissen',
            'question' => 'Welches winterliche Gewürz passt besonders gut zu Schokoladen- oder Vanilleeis und stammt von den Blütenknospen eines tropischen Baumes?',
            'options' => ['Gewürznelke', 'Safran', 'Anis', 'Piment'],
            'correct_index' => 0,
            'fun_fact' => 'Getrocknete Gewürznelken erinnern in ihrer Form an kleine Nägel – daher auch der englische Name „clove“ (von lateinisch „clavus“).',
        ],
        [
            'id' => 'q28',
            'category' => 'Winter & Natur',
            'question' => 'Warum knirscht frischer Pulverschnee bei sehr strengem Frost unter den Schuhen besonders laut?',
            'options' => [
                'Weil die Eiskristalle bei großer Kälte spröde sind und beim Zertreten brechen statt schmelzen',
                'Weil kleine Luftblasen im Boden platzen',
                'Weil der Schall im Winter langsamer wird',
                'Weil Streusand im Schnee schwingt',
            ],
            'correct_index' => 0,
            'fun_fact' => 'Nahe 0 °C bildet Druck kurzzeitig einen Wasserfilm und der Schnee bleibt leiser; unter -10 °C brechen die trockenen Kristalle hörbar.',
        ],
    ];

    $indexed = [];
    foreach ($questions as $question) {
        $indexed[$question['id']] = $question;
    }

    return $indexed;
}

function getChristmasQuizQuestionById(string $quizId): ?array
{
    $pool = getChristmasQuizQuestionPool();
    return $pool[$quizId] ?? null;
}

function sanitizeQuizForClient(array $quiz): array
{
    return [
        'id' => (string)$quiz['id'],
        'category' => (string)$quiz['category'],
        'question' => (string)$quiz['question'],
        'options' => array_values($quiz['options']),
    ];
}

function selectNextChristmasQuizQuestion(int $userId, array $askedIds = [], int $hopCount = 0): array
{
    $pool = getChristmasQuizQuestionPool();
    $askedLookup = array_fill_keys(array_map('strval', $askedIds), true);
    $candidates = array_values(array_filter(
        $pool,
        static fn(array $q): bool => !isset($askedLookup[(string)$q['id']])
    ));

    if (empty($candidates)) {
        $candidates = array_values($pool);
    }

    $seed = $userId . '|xmas-quiz|' . count($askedIds) . '|' . $hopCount;
    $index = abs(crc32($seed)) % count($candidates);

    return $candidates[$index];
}

function evaluateChristmasQuizAnswer(
    string $quizId,
    int $answerIndex,
    int $userId,
    array $askedIds = [],
    int $hopCount = 0
): array {
    $quiz = getChristmasQuizQuestionById($quizId);
    if (!$quiz) {
        $quiz = selectNextChristmasQuizQuestion($userId, $askedIds, $hopCount);
    }

    $correctIndex = (int)$quiz['correct_index'];
    $isCorrect = $answerIndex === $correctIndex;

    return [
        'quiz' => $quiz,
        'is_correct' => $isCorrect,
        'selected_index' => $answerIndex,
        'correct_index' => $correctIndex,
        'correct_option' => (string)($quiz['options'][$correctIndex] ?? ''),
        'fun_fact' => (string)($quiz['fun_fact'] ?? ''),
    ];
}
