<?php
/**
 * Keyword search over nafter-knowledge.txt (no AI needed).
 *
 * Splits the file into topics ("## Title", optional "Link:" / "Keywords:", then the answer)
 * and ranks them for a visitor's question with BM25, giving extra weight to titles and keywords.
 * Small spelling mistakes are tolerated ("pricng" finds "pricing").
 */

declare(strict_types=1);

final class KnowledgeSearch
{
    private const STOPWORDS = [
        'a', 'about', 'an', 'and', 'any', 'are', 'as', 'at', 'be', 'been', 'but', 'by', 'can', 'could', 'did', 'do', 'does',
        'for', 'from', 'get', 'give', 'have', 'hello', 'help', 'hi', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'know',
        'let', 'me', 'my', 'need', 'nafter', 'nafters', 'of', 'on', 'or', 'our', 'please', 'pls', 'plz', 'provide', 'regarding',
        'should', 'so', 'some', 'tell', 'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'to',
        'u', 'ur', 'us', 'want', 'was', 'we', 'what', 'whats', 'when', 'which', 'why', 'will', 'with', 'would', 'you',
        'your', 'yours', 'technologies', 'technology', 'company', 'sir', 'madam', 'kindly', 'details', 'detail', 'info',
        'information', 'explain', 'like', 'also', 'more',
    ];

    // Words customers use -> words found in the knowledge file.
    private const SYNONYMS = [
        'charge' => ['pricing'], 'charges' => ['pricing'], 'fee' => ['pricing'], 'fees' => ['pricing'], 'rate' => ['pricing'],
        'costing' => ['pricing'], 'quotation' => ['quote'], 'bot' => ['chatbot'], 'erp' => ['ems'], 'billing' => ['pos'],
        'vacancy' => ['careers'], 'vacancies' => ['careers'], 'hiring' => ['careers'], 'number' => ['phone'],
        'mail' => ['email'], 'located' => ['address'], 'where' => ['address'], 'app' => ['mobile'], 'apps' => ['mobile'],
        'site' => ['website'], 'calling' => ['voice'], 'calls' => ['voice'], 'scan' => ['ocr'], 'camera' => ['cctv'],
        'cameras' => ['cctv'], 'builder' => ['construction'], 'builders' => ['construction'], 'shop' => ['retail'],
        'store' => ['retail'], 'clinic' => ['healthcare'], 'hospital' => ['healthcare'], 'safe' => ['security'],
    ];

    private const K1 = 1.4;
    private const B  = 0.4;

    /** @var list<array{title:string, link:string, body:string, tf:array<string,float>, len:float}> */
    private array $topics = [];
    /** @var array<string,int> document frequency per term */
    private array $df = [];
    private float $avgLen = 1.0;

    public function __construct(string $file)
    {
        $this->load($file);
    }

    public function count(): int
    {
        return count($this->topics);
    }

    /**
     * @return list<array{title:string, link:string, body:string, score:float}>
     */
    public function search(string $query, int $limit = 3): array
    {
        $terms = $this->queryTerms($query);
        if ($terms === [] || $this->topics === []) {
            return [];
        }

        $n = count($this->topics);
        $results = [];
        foreach ($this->topics as $topic) {
            $score = 0.0;
            foreach ($terms as $term => $weight) {
                $tf = $topic['tf'][$term] ?? 0.0;
                if ($tf <= 0) {
                    continue;
                }
                $idf = log(1 + ($n - $this->df[$term] + 0.5) / ($this->df[$term] + 0.5));
                $score += $weight * $idf * ($tf * (self::K1 + 1)) / ($tf + self::K1 * (1 - self::B + self::B * $topic['len'] / $this->avgLen));
            }
            if ($score > 0) {
                $results[] = ['title' => $topic['title'], 'link' => $topic['link'], 'body' => $topic['body'], 'score' => round($score, 3)];
            }
        }
        usort($results, static fn ($a, $b) => $b['score'] <=> $a['score']);
        return array_slice($results, 0, $limit);
    }

    // ------------------------------------------------------------------------

    private function load(string $file): void
    {
        if (!is_file($file)) {
            return;
        }
        $current = null;
        foreach (preg_split('/\R/', (string) file_get_contents($file)) as $line) {
            if (str_starts_with($line, '## ')) {
                if ($current !== null) {
                    $this->addTopic($current);
                }
                $current = ['title' => trim(substr($line, 3)), 'link' => '', 'keywords' => '', 'body' => []];
                continue;
            }
            if ($current === null || preg_match('/^#(\s|$)/', $line)) {
                continue; // header comments
            }
            if ($current['body'] === [] && preg_match('/^Link:\s*(\S+)/i', $line, $m)) {
                $current['link'] = $m[1];
            } elseif ($current['body'] === [] && preg_match('/^Keywords:\s*(.*)$/i', $line, $m)) {
                $current['keywords'] = $m[1];
            } else {
                $current['body'][] = $line;
            }
        }
        if ($current !== null) {
            $this->addTopic($current);
        }

        $total = 0.0;
        foreach ($this->topics as $t) {
            $total += $t['len'];
        }
        $this->avgLen = $this->topics ? $total / count($this->topics) : 1.0;
    }

    private function addTopic(array $t): void
    {
        $body = trim(implode("\n", $t['body']));
        if ($t['title'] === '' || $body === '') {
            return;
        }
        // Title and keywords count 3x as much as words in the answer text.
        $tf = [];
        foreach ([[$t['title'], 3.0], [$t['keywords'], 3.0], [$body, 1.0]] as [$text, $w]) {
            foreach ($this->tokens($text) as $tok) {
                $tf[$tok] = ($tf[$tok] ?? 0.0) + $w;
            }
        }
        foreach (array_keys($tf) as $tok) {
            $this->df[$tok] = ($this->df[$tok] ?? 0) + 1;
        }
        $this->topics[] = ['title' => $t['title'], 'link' => $t['link'], 'body' => $body, 'tf' => $tf, 'len' => array_sum($tf)];
    }

    /** @return array<string,float> term => weight */
    private function queryTerms(string $query): array
    {
        $terms = [];
        foreach ($this->tokens($query) as $tok) {
            $match = isset($this->df[$tok]) ? $tok : $this->closest($tok);
            if ($match !== null) {
                $terms[$match] = max($terms[$match] ?? 0, $match === $tok ? 1.0 : 0.8);
            }
            $raw = rtrim($tok, 's');
            foreach (self::SYNONYMS[$tok] ?? self::SYNONYMS[$raw] ?? [] as $syn) {
                $syn = $this->stem($syn);
                if (isset($this->df[$syn])) {
                    $terms[$syn] = max($terms[$syn] ?? 0, 0.7);
                }
            }
        }
        return $terms;
    }

    /** Nearest known word for a misspelling, or null. */
    private function closest(string $tok): ?string
    {
        $len = strlen($tok);
        if ($len < 4) {
            return null;
        }
        $maxDist = $len >= 6 ? 2 : 1;
        $best = null;
        $bestDist = $maxDist + 1;
        foreach (array_keys($this->df) as $word) {
            $word = (string) $word; // numeric words become int array keys
            if (abs(strlen($word) - $len) > $maxDist || $word[0] !== $tok[0]) {
                continue;
            }
            $d = levenshtein($tok, $word);
            if ($d < $bestDist) {
                $best = $word;
                $bestDist = $d;
            }
        }
        return $best;
    }

    /** @return list<string> */
    private function tokens(string $text): array
    {
        $text = mb_strtolower($text);
        $text = str_replace(['e-invoice', 'e-way', 'on-prem', 'on-premise'], ['einvoice', 'eway', 'onprem', 'onprem'], $text);
        $words = preg_split('/[^\p{L}\p{N}]+/u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $out = [];
        foreach ($words as $w) {
            if (in_array($w, self::STOPWORDS, true) || (strlen($w) < 2 && !ctype_digit($w))) {
                continue;
            }
            $out[] = $this->stem($w);
        }
        return $out;
    }

    /** Very light English stemming so "prices"/"pricing"/"priced" meet. */
    private function stem(string $w): string
    {
        if (strlen($w) <= 3 || ctype_digit($w)) {
            return $w;
        }
        foreach (['ings' => '', 'ing' => '', 'ies' => 'y', 'ed' => '', 's' => ''] as $suffix => $rep) {
            if (str_ends_with($w, $suffix) && !str_ends_with($w, 'ss') && strlen($w) - strlen($suffix) >= 3) {
                $w = substr($w, 0, -strlen($suffix)) . $rep;
                break;
            }
        }
        // price / prices / pricing / priced -> "pric"
        return strlen($w) > 4 && str_ends_with($w, 'e') ? substr($w, 0, -1) : $w;
    }
}
