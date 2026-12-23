/* ==========================================
   Korean (ko) mission content

   Loaded on demand by missionLoader when the language is Korean.
   Code blocks, Rust identifiers and Soroban SDK names are intentionally
   left untranslated.
   ========================================== */

export const missionLocale = {
    'hello-soroban': {
        title: '첫 번째 컨트랙트',
        story: `# 각성

당신은 **별의 성채** 문 앞에 서 있습니다. 알려진 우주의 가장자리를 도는 빛나는 요새입니다. Soroban의 수호자들이 당신의 도착을 감지했습니다.

*"또 한 명의 구도자로군."* 장로 수호자가 속삭입니다. *"자격을 증명하려면 첫 번째 스마트 컨트랙트를 벼려 내야 한다."*

## 당신의 임무

첫 Soroban 스마트 컨트랙트를 만드세요. 이름을 받아 인사말을 반환하는 \`hello\` 함수가 있는 간단한 컨트랙트입니다.

## 배우게 될 내용

- \`#[contract]\`와 \`#[contractimpl]\` 속성
- 블록체인으로 통하는 관문인 \`Env\` 타입
- 문자열과 비슷한 값을 위한 \`Symbol\` 타입
- \`Vec<Symbol>\`을 반환하는 방법

## 핵심 개념

\`\`\`rust
#[contract]          // Marks your struct as a contract
#[contractimpl]      // Contains the contract methods
Env                  // The execution environment
Symbol               // A small, efficient string type
\`\`\`

코드 템플릿을 완성해 모든 검사를 통과하세요. 수호자들이 당신의 첫 컨트랙트를 기다리고 있습니다.`,
        learningGoal: 'hello 함수를 가진 첫 Soroban 스마트 컨트랙트 만들기',
        hints: [
            '`pub fn hello(env: Env, to: Symbol) -> Vec<Symbol>`로 시작하세요',
            '`vec![]` 매크로의 첫 번째 인수로 `&env`를 사용하세요',
            '전체 반환 줄: `vec![&env, symbol_short!("Hello"), to]`',
        ],
    },
    'greetings-protocol': {
        title: '인사 프로토콜',
        story: `# 📡 신호탑

첫 번째 문이 열렸습니다. 당신은 메시지가 Stellar 네트워크 전체로 물결치듯 퍼져 나가는 **신호탑**으로 나아갑니다.

*"소통은 곧 힘이다."* 탑지기가 말합니다. *"너의 컨트랙트는 데이터를 다루는 법, 즉 입력을 받아 구조화된 응답을 돌려주는 법을 배워야 한다."*

## 당신의 임무

여러 함수를 가진 컨트랙트를 만드세요:
- \`greet\`: 이름을 받아 맞춤 인사말을 반환합니다
- \`count_chars\`: 문자열을 받아 길이를 u32로 반환합니다

## 배우게 될 내용

- 하나의 컨트랙트에 여러 함수 작성하기
- Soroban에서 \`String\` 타입 다루기
- 함수에서 서로 다른 타입 반환하기
- \`symbol_short!\` 매크로

## 핵심 개념

\`\`\`rust
String              // Full string type in Soroban
symbol_short!()     // Create a Symbol from a short literal
u32                 // Unsigned 32-bit integer
\`\`\``,
        learningGoal: '반환 타입이 서로 다른 여러 함수를 가진 컨트랙트 만들기',
        hints: [
            'greet 함수의 시그니처: `pub fn greet(env: Env, name: Symbol) -> Vec<Symbol>`',
            'count_chars의 경우: `pub fn count_chars(env: Env, text: String) -> u32`',
            '문자열 길이는 `text.len()`으로 구하세요',
        ],
    },
    'counter-vault': {
        title: '카운터 금고',
        story: `# 🔐 기억의 금고

당신은 고대인들이 시간을 넘어 이어질 지혜를 보관한 **기억의 금고**로 내려갑니다.

*"기억이 없는 컨트랙트는 영혼이 없는 존재와 같다."* 금고지기가 중얼거립니다. *"저장하고 꺼내는 법을, 기억하는 법을 배워라."*

## 당신의 임무

값을 계속 유지하는 카운터 컨트랙트를 만드세요:
- \`increment\`: 카운터를 1 증가시킵니다
- \`get_count\`: 현재 카운트를 반환합니다

## 배우게 될 내용

- \`env.storage().instance()\`를 사용하는 **영구 스토리지**
- 상태 읽기와 쓰기
- 스토리지 키로 쓰는 \`Symbol\` 패턴
- \`.unwrap_or()\`로 기본값 지정하기

## 핵심 개념

\`\`\`rust
env.storage().instance().set(&key, &value)  // Write
env.storage().instance().get(&key)          // Read (returns Option)
.unwrap_or(default)                         // Default if None
\`\`\``,
        learningGoal: '영구 스토리지를 사용해 상태를 가진 카운터 컨트랙트 만들기',
        hints: [
            '카운트를 읽을 때 `env.storage().instance().get(&COUNTER)`를 사용하세요',
            '값이 없을 때 기본값 0을 쓰려면 `.unwrap_or(0)`을 사용하세요',
            '새 카운트를 저장할 때 `env.storage().instance().set(&COUNTER, &new_count)`를 사용하세요',
        ],
    },
    'guardian-ledger': {
        title: '수호자 원장',
        story: `# 📋 수호자 원장

의회당이 고대의 빛으로 빛납니다. 당신 앞에는 자신을 증명한 모든 이의 명부인 **수호자 원장**이 놓여 있습니다.

*"이 땅을 지키려면 누가 행동할 수 있는지 통제해야 한다."* 의회의 수장이 선언합니다. *"접근 제어의 기술을 배워라."*

## 당신의 임무

접근 제어가 있는 등록부 컨트랙트를 만드세요:
- \`register\`: 새 수호자를 등록합니다(이름을 저장)
- \`get_guardian\`: 주소로 수호자의 이름을 조회합니다
- 초기화할 때 설정되는 \`admin\` 주소

## 배우게 될 내용

- 사용자 신원을 나타내는 \`Address\` 타입
- 접근 제어를 위한 \`require_auth()\`
- 키-값 쌍을 위한 \`Map\` 타입 다루기
- 컨트랙트 초기화 패턴

## 핵심 개념

\`\`\`rust
Address                     // Represents an account/identity
address.require_auth()      // Ensures the caller is authorized
Map<Address, Symbol>        // Key-value mapping
\`\`\``,
        learningGoal: 'Address와 require_auth로 접근 제어 구현하기',
        hints: [
            'init 함수는 관리자를 저장합니다: `env.storage().instance().set(&ADMIN, &admin)`',
            'register에서는 저장하기 전에 `who.require_auth()`를 호출하세요',
            '저장 방법: `env.storage().instance().set(&who, &name)`',
        ],
    },
    'token-forge': {
        title: '토큰 대장간',
        story: `# ⚒️ 토큰 대장간

성채 깊은 곳에는 순수한 논리로 디지털 자산을 주조하는 **토큰 대장간**이 있습니다.

*"화폐는 모든 경제의 생명줄이다."* 대장장이가 말합니다. *"계정 사이에 옮길 수 있는 토큰을 만들어 보아라."*

## 당신의 임무

간단한 토큰 컨트랙트를 만드세요:
- \`mint\`: 주소에 토큰을 발행합니다(관리자만 가능)
- \`balance\`: 주소의 잔액을 반환합니다
- \`transfer\`: 한 주소에서 다른 주소로 토큰을 옮깁니다

## 배우게 될 내용

- 토큰 잔액 관리
- 권한 확인이 있는 전송 로직
- 관리자 전용 함수
- 잔액을 위한 정수 연산

## 핵심 개념

\`\`\`rust
// Admin check pattern
admin.require_auth();

// Balance management
let bal: i128 = env.storage().persistent().get(&from).unwrap_or(0);
\`\`\``,
        learningGoal: 'mint, balance, transfer 함수를 가진 기본 토큰 만들기',
        hints: [
            'mint: 스토리지에서 admin을 가져와 admin.require_auth()를 호출한 다음 잔액을 갱신하세요',
            'balance: `env.storage().persistent().get(&account).unwrap_or(0)`',
            'transfer: 보내는 쪽에 require_auth를 요구하고, 양쪽 잔액을 읽은 뒤 둘 다 갱신하세요',
        ],
    },
    'time-lock': {
        title: '시간 잠금',
        story: `# ⏳ 시간의 문

**시간의 문**이 당신 앞에 서 있습니다. 그 장치는 원장의 박자에 맞춰 째깍거립니다.

*"시간은 무기다."* 시간의 수호자가 말합니다. *"블록의 흐름에 따라 잠그고 여는 법을 배워라."*

## 당신의 임무

시간으로 잠기는 금고를 만드세요:
- \`lock\`: 지정한 원장 시퀀스 번호까지 토큰을 잠급니다
- \`unlock\`: 잠금 기간이 지났으면 토큰을 풀어 줍니다
- \`get_lock_info\`: 잠금이 만료되는 시점을 반환합니다

## 배우게 될 내용

- 시간 기반 로직을 위한 원장 시퀀스 / 타임스탬프
- 블록체인 상태에 따른 조건부 실행
- 현재 블록을 알려 주는 \`env.ledger().sequence()\`
- 오류 처리를 위한 패닉 패턴

## 핵심 개념

\`\`\`rust
env.ledger().sequence()  // Current ledger sequence number
panic!("message")        // Abort with error
\`\`\``,
        learningGoal: '원장 시퀀스를 사용해 시간 기반 조건 로직 구현하기',
        hints: [
            '현재 원장 번호는 `env.ledger().sequence()`로 가져오세요',
            '비교: `if current_seq < unlock_at { panic!("Still locked"); }`',
            '잠금을 해제한 뒤 스토리지를 비우세요: `env.storage().instance().remove(&key)`',
        ],
    },
    'multi-party-pact': {
        title: '다자간 협약',
        story: `# 🤝 협약의 전당

당신은 수호자의 자리에 오르기 전 마지막 시험인 **협약의 전당**에 도달했습니다.

*"스마트 컨트랙트의 진정한 힘은..."* 대장로가 선언합니다. *"낯선 이들 사이에도 신뢰를 만들어 낸다는 데 있다."*

## 당신의 임무

다중 서명 합의 컨트랙트를 만드세요:
- \`create_pact\`: 서명 N개가 필요한 협약을 만듭니다
- \`sign_pact\`: 참여자가 협약에 서명합니다
- \`is_complete\`: 필요한 서명이 모두 모였는지 확인합니다
- \`get_signers\`: 서명한 사람을 반환합니다

## 배우게 될 내용

- 컨트랙트에서 복잡한 데이터 구조 사용하기
- 다자간 권한 부여
- 스토리지로 개수를 세고 추적하기
- 실제 거버넌스 패턴 만들기

## 핵심 개념

\`\`\`rust
// Track signer count
let count: u32 = env.storage().instance()
    .get(&SIGNER_COUNT).unwrap_or(0);

// Store with dynamic keys
env.storage().instance().set(&signer_key, &true);
\`\`\``,
        learningGoal: '복잡한 상태를 관리하는 다중 서명 협약 컨트랙트 만들기',
        hints: [
            'create_pact에서: 설명, 필요한 서명 수, 그리고 초깃값이 0인 서명 완료 수를 저장하세요',
            'sign_pact에서: 현재 수를 읽어 1을 더한 뒤 다시 저장하세요',
            'is_complete에서: signed >= required인지 비교하세요',
        ],
    },
    'vault-manager': {
        title: '금고 관리자',
        story: `# 🏦 데이터 요새

협약의 전당 너머에는 수많은 사용자의 잔액을 보관하고 지키는 **데이터 요새**가 있습니다.

*"잔액 하나쯤은 쉬운 일이지."* 금고 설계자가 말합니다. *"여러 잔액을 관리하는 것, 그것이 스토리지 설계의 기술이다."*

## 당신의 임무

여러 사용자의 잔액을 관리하는 금고 컨트랙트를 만드세요:
- \`deposit\`: 사용자 잔액에 자금을 추가합니다(사용자 인증 필요)
- \`withdraw\`: 사용자 잔액에서 자금을 뺍니다(사용자 인증 필요)
- \`get_balance\`: 사용자의 현재 잔액을 반환합니다

## 배우게 될 내용

- 다중 사용자 상태를 위한 \`Map<Address, i128>\`
- 사용자별 권한 확인을 위한 \`Env::require_auth()\`
- 복잡한 키를 사용하는 영구 스토리지
- 안전한 산술 연산 패턴

## 핵심 개념

\`\`\`rust
// Map for multiple balances
let mut balances: Map<Address, i128> = env.storage()
    .instance()
    .get(&BALANCES)
    .unwrap_or(Map::new(&env));

// Per-user auth
user.require_auth();

// Update and persist
balances.set(user, &(current + amount));
env.storage().instance().set(&BALANCES, &balances);
\`\`\``,
        learningGoal: 'Map 스토리지 패턴으로 다중 사용자 금고 만들기',
        hints: [
            'Map<Address, i128>에 사용자 잔액을 저장하세요',
            '사용자 잔액을 바꾸기 전에 user.require_auth()를 호출하세요',
            '.unwrap_or(Map::new(&env))를 사용해 스토리지에서 Map을 읽으세요',
            'deposit: 현재 잔액을 가져와 금액을 더한 뒤 다시 저장하세요',
        ],
    },
    'event-emitter': {
        title: '이벤트 발신기',
        story: `# 📡 신호 등대

데이터 요새 꼭대기에는 Stellar 네트워크 전체에 이벤트를 알리는 **신호 등대**가 서 있습니다.

*"말하는 컨트랙트가 이해받는 컨트랙트다."* 등대지기가 말합니다. *"이벤트는 무슨 일이 일어났는지 세상에 알려 준다."*

## 당신의 임무

키-값 데이터를 저장하고 상태가 바뀔 때마다 이벤트를 발생시키는 컨트랙트를 만드세요:
- \`set_value\`: 값을 저장하고 키와 값을 담은 이벤트를 발생시킵니다
- \`get_value\`: 키로 저장된 값을 가져옵니다
- \`get_all_keys\`: 저장된 모든 키를 반환합니다

## 배우게 될 내용

- 이벤트를 발생시키는 \`env.events().publish()\`
- 키를 동적으로 추적하는 \`Vec<Symbol>\`
- 이벤트 기반 컨트랙트 설계
- Stellar의 발행-구독 패턴

## 핵심 개념

\`\`\`rust
// Emit an event
env.events().publish(
    &symbol_short!("set_value"),
    (key, value),
);

// Track keys in a Vec
let mut keys = env.storage().instance()
    .get(&KEYS)
    .unwrap_or(Vec::new(&env));
keys.push_back(key);
\`\`\``,
        learningGoal: '키-값 저장소 컨트랙트에서 이벤트 발생시키기',
        hints: [
            '토픽 Symbol과 이벤트 데이터를 넣어 env.events().publish()를 사용하세요',
            '저장된 모든 키를 추적하려면 Vec<Symbol>을 사용하세요',
            '새 키는 keys.push_back(key)로 추가하세요',
        ],
    },
    'approval-manager': {
        title: '승인 관리자',
        story: `# ✋ 위임의 방

데이터 요새 안에는 사용 한도를 통해 신뢰를 공식화하는 **위임의 방**이 있습니다.

*"언제나 직접 나설 수는 없다."* 위임의 대가가 설명합니다. *"때로는 다른 이가 너를 대신해 행동하도록 권한을 맡겨야 한다."*

## 당신의 임무

다른 사람이 대신 자금을 쓰도록 승인할 수 있는 컨트랙트를 만드세요:
- \`approve\`: 소유자가 사용자에게 지정한 금액만큼 권한을 줍니다
- \`transfer_from\`: 권한을 받은 사용자가 소유자의 자금을 받는 사람에게 보냅니다
- \`allowance\`: 사용자에게 승인된 금액을 확인합니다

## 배우게 될 내용

- 중첩된 키-값 패턴(owner -> spender -> allowance)
- 위임된 권한 부여
- 주소 두 개로 이루어진 스토리지 키
- 사용 한도 차감 패턴

## 핵심 개념

\`\`\`rust
// Compound storage key for allowances
let allowance_key = (owner.clone(), spender.clone());
env.storage().instance().set(&allowance_key, &amount);

// Read nested allowance
env.storage().instance().get(&(owner, spender))
    .unwrap_or(0)
\`\`\``,
        learningGoal: '사용 한도와 위임 전송 시스템 구현하기',
        hints: [
            '튜플 (Address, Address)를 복합 스토리지 키로 사용하세요',
            'approve에서: (owner, spender) 쌍의 사용 한도를 저장하세요',
            'transfer_from에서: spender에게 require_auth를 요구하고, 한도를 확인해 차감한 뒤 잔액을 갱신하세요',
        ],
    },
    'crowdfund': {
        title: '크라우드펀딩 캠페인',
        story: `# 🎯 크라우드포지 경기장

당신은 모두의 힘으로 아이디어를 현실로 만드는 **크라우드포지 경기장**에 들어섭니다.

*"혼자서도 너는 강하다."* 경매인이 외칩니다. *"하지만 함께라면 별도 움직일 수 있지. 사람들이 후원할 수 있는 캠페인을 만들어라."*

## 당신의 임무

크라우드펀딩 컨트랙트를 만드세요:
- \`init\`: 모금 목표와 마감 기한(원장 시퀀스)을 설정합니다
- \`contribute\`: 후원자의 자금을 추가합니다
- \`check_goal\`: 총 후원금 >= 목표이면 true를 반환합니다
- \`get_total_raised\`: 모인 총 자금을 반환합니다

## 배우게 될 내용

- 시간 기반 마감을 위한 원장 시퀀스
- 에스크로와 비슷한 자금 적립
- 조건 검사를 통한 목표 추적
- 여러 후원자의 상태 관리

## 핵심 개념

\`\`\`rust
// Track total raised
let total: i128 = env.storage().instance()
    .get(&TOTAL_RAISED)
    .unwrap_or(0);

env.storage().instance().set(&TOTAL_RAISED, &(total + amount));

// Check deadline
let deadline: u32 = env.storage().instance()
    .get(&DEADLINE)
    .unwrap_or(0);
if env.ledger().sequence() > deadline { panic!("Campaign ended"); }
\`\`\``,
        learningGoal: '목표 금액과 마감 기한을 추적하는 크라우드펀딩 컨트랙트 만들기',
        hints: [
            'init에서: 목표 금액과 마감 원장 시퀀스를 저장하세요',
            'contribute에서: 마감이 지나지 않았는지 확인하고 금액을 총액에 더하세요',
            'check_goal에서: 모인 총액을 목표와 비교하세요',
        ],
    },
    'escrow-agent': {
        title: '에스크로 대리인',
        story: `# 🤲 신뢰의 거래소

크라우드포지 경기장 깊은 곳에는 낯선 이들 사이의 거래를 중재하는 **신뢰의 거래소**가 있습니다.

*"신뢰는 가장 귀한 화폐다."* 에스크로 중재인이 말합니다. *"조건이 충족될 때까지 가치를 맡아 두는 시스템을 만들어라."*

## 당신의 임무

구매자, 판매자, 중재자가 있는 에스크로 컨트랙트를 만드세요:
- \`init\`: 구매자, 판매자, 중재자 주소로 에스크로를 설정합니다
- \`deposit\`: 구매자가 에스크로에 자금을 예치합니다
- \`release\`: 중재자가 판매자에게 자금을 지급합니다
- \`refund\`: 중재자가 구매자에게 환불합니다

## 배우게 될 내용

- 다자간 컨트랙트 초기화
- 세 주체의 권한 부여 패턴
- 에스크로 수명 주기를 위한 상태 머신
- 분쟁 해결 패턴

## 핵심 개념

\`\`\`rust
// Multi-party init
pub fn init(env: Env, buyer: Address, seller: Address, arbiter: Address) {
    env.storage().instance().set(&BUYER, &buyer);
    env.storage().instance().set(&SELLER, &seller);
    env.storage().instance().set(&ARBITER, &arbiter);
}

// Arbiter-only functions
arbiter.require_auth();
\`\`\``,
        learningGoal: '분쟁 해결 기능이 있는 다자간 에스크로 컨트랙트 구현하기',
        hints: [
            'init에서: 구매자, 판매자, 중재자 주소를 저장하세요',
            'deposit에서: 구매자의 인증을 요구하고 금액을 저장하세요',
            'release에서: 중재자의 인증을 요구하고 판매자에게 보내세요',
            'refund에서: 중재자의 인증을 요구하고 구매자에게 돌려주세요',
        ],
    },
    'subscription': {
        title: '구독 관리자',
        story: `# 🔄 순환 엔진

고급 프로토콜 구역의 중심에서 **순환 엔진**이 윙윙거리며 자동화된 정기 계약을 움직입니다.

*"가장 강력한 컨트랙트는 계속 돌보지 않아도 작동하는 컨트랙트다."* 엔진 관리인이 말합니다. *"정기 결제를 징수하는 구독을 만들어라."*

## 당신의 임무

구독 관리 컨트랙트를 만드세요:
- \`subscribe\`: 사용자가 요금제를 구독합니다(요금제와 다음 청구 시점을 저장)
- \`collect\`: 청구 시점이 되면 구독료를 징수합니다
- \`cancel\`: 구독을 취소합니다
- \`get_subscription\`: 사용자의 구독 정보를 반환합니다

## 배우게 될 내용

- 원장 시퀀스를 사용하는 정기 청구 로직
- 구독 상태 관리
- 취소와 환불 패턴
- 시간 간격 계산

## 핵심 개념

\`\`\`rust
// Track subscription period
let interval: u32 = 1000; // billing every ~1000 ledgers
let next_billing: u32 = env.ledger().sequence() + interval;

// Check if billing is due
if env.ledger().sequence() >= next_billing {
    // collect payment
}
\`\`\``,
        learningGoal: '주기적으로 요금을 청구하는 정기 구독 컨트랙트 만들기',
        hints: [
            'subscribe에서: 요금제를 저장하고 next_billing을 현재 시퀀스 + 간격으로 설정하세요',
            'collect에서: 현재 시퀀스 >= next_billing인지 확인하고, 맞으면 징수한 뒤 next_billing을 갱신하세요',
            'cancel에서: 스토리지에서 구독 데이터를 지우세요',
        ],
    },
    'flash-loan': {
        title: '플래시 론 풀',
        story: `# ⚡ 번개 금고

성채의 가장 깊은 층에는 자본이 빛의 속도로 움직이는 **번개 금고**가 있습니다.

*"플래시 론은 컨트랙트 설계의 궁극적인 시험이다."* 번개의 집정관이 말합니다. *"단 하나의 트랜잭션 안에서 빌리고, 쓰고, 갚아라."*

## 당신의 임무

단순화한 플래시 론 풀을 만드세요:
- \`init\`: 풀의 잔액을 설정합니다
- \`flash_loan\`: 풀에서 빌립니다(같은 호출 안에서 갚아야 함)
- \`get_pool_balance\`: 현재 풀 잔액을 반환합니다
- \`repay\`: 빌린 금액에 약간의 수수료를 더해 갚습니다

## 배우게 될 내용

- 플래시 론의 원리(검증을 위해 단순화)
- 풀 잔액 관리
- 대출 수명 주기 추적
- 상환 시 수수료를 받는 패턴

## 핵심 개념

\`\`\`rust
// Track active loan
let loan: i128 = env.storage().instance()
    .get(&(borrower.clone(), LOAN_AMOUNT))
    .unwrap_or(0);

// Repay with fee
let fee = amount / 100; // 1% fee
env.storage().instance().set(&POOL, &(pool_bal + amount + fee));
\`\`\``,
        learningGoal: '단순화한 플래시 론 풀 컨트랙트 만들기',
        hints: [
            'init에서: 풀의 초기 잔액을 저장하세요',
            'flash_loan에서: 풀에 자금이 충분한지 확인하고, 풀에서 차감한 뒤 대출을 기록하세요',
            'repay에서: 대출이 있는지 확인하고, 자금과 수수료를 풀에 돌려준 뒤 대출 기록을 지우세요',
        ],
    },
    'permissions-rbac': {
        title: '권한 관리 RBAC',
        story: `# 🛡️ 역할의 전당

번개 금고 너머에는 체계적인 권한으로 접근을 다스리는 **역할의 전당**이 솟아 있습니다.

*"방랑하는 모든 이가 모든 문을 열 수 있는 것은 아니다."* 역할의 대가가 선언합니다. *"무엇을 할 수 있는지 역할이 정하는 시스템을 만들어라."*

## 당신의 임무

역할 기반 접근 제어 컨트랙트를 만드세요:
- \`grant_role\`: 관리자가 사용자에게 역할을 부여합니다
- \`revoke_role\`: 관리자가 사용자의 역할을 회수합니다
- \`has_role\`: 사용자가 특정 역할을 가졌는지 확인합니다
- \`get_admin\`: 컨트랙트 관리자를 반환합니다

## 배우게 될 내용

- 역할 기반 접근 제어(RBAC) 패턴
- 관리자 전용 특권 함수
- 역할 소속을 나타내는 복합 키
- 유연한 권한 설계

## 핵심 개념

\`\`\`rust
// Grant a role
let role_key = (user.clone(), role.clone());
env.storage().instance().set(&role_key, &true);

// Check role membership
env.storage().instance()
    .get(&(user.clone(), role.clone()))
    .unwrap_or(false)
\`\`\``,
        learningGoal: '역할 기반 접근 제어 컨트랙트 구현하기',
        hints: [
            'init에서: 관리자 주소를 저장하세요',
            'grant_role에서: 관리자의 인증을 요구하고 사용자의 역할을 저장하세요',
            'revoke_role에서: 관리자의 인증을 요구하고 역할을 제거하세요',
            'has_role에서: 역할 키가 있고 값이 true인지 확인하세요',
        ],
    },
    'oracle-feed': {
        title: '오라클 피드',
        story: `# 📊 오라클 첨탑

프로덕션 시스템 구역의 정점에는 오프체인 데이터가 블록체인으로 들어오는 **오라클 첨탑**이 서 있습니다.

*"데이터가 없으면 스마트 컨트랙트는 앞을 볼 수 없다."* 오라클 현자가 말합니다. *"온체인과 오프체인 세계를 잇는 다리를 놓아라."*

## 당신의 임무

가격 오라클 컨트랙트를 만드세요:
- \`update_price\`: 관리자가 자산 쌍의 가격을 갱신합니다
- \`get_price\`: 자산 쌍의 현재 가격을 반환합니다
- \`get_last_updated\`: 가격이 마지막으로 갱신된 시점을 반환합니다
- \`get_all_assets\`: 추적 중인 모든 자산 쌍을 반환합니다

## 배우게 될 내용

- 오라클 데이터 피드 패턴
- 관리자 전용 갱신 함수
- 타임스탬프/시퀀스 추적
- Vec<Symbol>로 자산 쌍 관리하기

## 핵심 개념

\`\`\`rust
// Store price with metadata
pub fn update_price(env: Env, asset: Symbol, price: i128) {
    admin.require_auth();
    env.storage().instance().set(&asset, &price);
    env.storage().instance()
        .set(&(asset.clone(), TIMESTAMP), &env.ledger().sequence());
}
\`\`\``,
        learningGoal: '관리자가 갱신하는 온체인 가격 오라클 만들기',
        hints: [
            'update_price에서: 관리자의 인증을 요구하고 가격과 시퀀스를 저장하세요',
            'get_price에서: 자산의 가격을 찾아 반환하세요',
            'get_last_updated에서: 자산에 저장된 시퀀스를 반환하세요',
            'get_all_assets에서: event-emitter처럼 Vec<Symbol>로 자산을 추적하세요',
        ],
    },
    'governor-simple': {
        title: '간단한 거버너',
        story: `# 🏛️ 거버넌스의 전당

마지막 방이 기다립니다. 이 세계 전체의 운명이 모두의 뜻으로 정해지는 **거버넌스의 전당**입니다.

*"가장 위대한 스마트 컨트랙트는 공동체가 스스로를 다스리게 한다."* 대장로가 선포합니다. *"투표를 통해 제안이 법이 되는 시스템을 만들어라."*

## 당신의 임무

제안과 투표가 있는 거버넌스 컨트랙트를 만드세요:
- \`create_proposal\`: 설명과 투표 기간이 있는 제안을 만듭니다
- \`vote\`: 진행 중인 제안에 투표합니다(찬성/반대)
- \`execute\`: 제안이 통과하면 실행합니다
- \`get_proposal\`: 제안의 세부 정보를 반환합니다

## 배우게 될 내용

- 온체인 거버넌스의 작동 방식
- 제안의 수명 주기(생성 → 투표 → 실행)
- Map<Address, bool>로 투표 집계하기
- 정족수와 승인 기준 로직

## 핵심 개념

\`\`\`rust
// Track votes per proposal
let mut votes: Map<Address, bool> = env.storage().instance()
    .get(&VOTES)
    .unwrap_or(Map::new(&env));
votes.set(&voter, &support);

// Count approval
let yes_votes: u32 = /* count votes where value is true */
let no_votes: u32 = /* count votes where value is false */
\`\`\``,
        learningGoal: '제안과 투표를 갖춘 온체인 거버넌스 시스템 완성하기',
        hints: [
            'create_proposal에서: 설명, 마감 기한, 찬성/반대 수를 저장하세요',
            'vote에서: 제안이 진행 중인지 확인하고, 투표자의 선택을 기록한 뒤 집계를 갱신하세요',
            'execute에서: 제안이 통과했는지(yes > no) 확인하고 실행됨으로 표시하세요',
        ],
    },
    'reentrancy-guard': {
        title: '재진입 방어',
        story: `# 🛡️ 취약점의 대장간

성채 깊은 지하에는 망가진 컨트랙트를 온전하게 되돌리는 **취약점의 대장간**이 있습니다.

*"스마트 컨트랙트에서 가장 위험한 취약점은 재진입이다."* 보안의 현자가 경고합니다. *"상태를 쥔 채 외부 코드를 호출하는 컨트랙트는 악용될 수 있다."*

## 당신의 임무

아래의 금고 컨트랙트는 재진입에 취약합니다. 자금을 보낸 뒤에야 잔액을 갱신하기 때문입니다. 재진입을 막는 불리언 플래그, 즉 **뮤텍스 방어** 패턴으로 고치세요.

취약한 코드의 문제:
- 상태를 갱신하기 전에 자금을 보내는 \`withdraw\`(버그)
- 재진입 방어가 전혀 없음

고치는 방법:
1. \`false\`로 초기화한 \`MUTEX\` 불리언 스토리지 키를 추가합니다
2. \`withdraw\`가 시작될 때 \`true\`로 설정합니다
3. \`withdraw\`가 끝날 때 다시 \`false\`로 설정합니다
4. 진입할 때 뮤텍스를 확인하고 이미 잠겨 있으면 패닉을 일으킵니다

## 배우게 될 내용

- 재진입 취약점 찾아내기
- 예방을 위한 뮤텍스/방어 패턴
- 검사-효과-상호작용(Check-effects-interaction) 패턴
- 보안을 우선하는 개발 태도

## 핵심 개념

\`\`\`rust
// Mutex guard pattern
if env.storage().instance().get(&MUTEX).unwrap_or(false) {
    panic!("Reentrancy detected");
}
env.storage().instance().set(&MUTEX, &true);
// ... vulnerable operations ...
env.storage().instance().set(&MUTEX, &false);
\`\`\``,
        learningGoal: '뮤텍스 방어 패턴으로 재진입 취약점 고치기',
        hints: [
            'MUTEX 상수를 추가하세요: `const MUTEX: Symbol = symbol_short!("MUTEX");`',
            'withdraw의 시작 부분에서 뮤텍스가 true인지 확인하고, 맞으면 패닉을 일으키세요',
            '잔액을 갱신하기 전에 뮤텍스를 true로, 갱신한 뒤에 false로 설정하세요',
        ],
    },
    'access-control-fix': {
        title: '접근 제어 수정',
        story: `# 🔓 권한의 균열

**권한의 균열**은 망가진 권한 로직을 고치는 훈련장입니다.

*"두 번째로 흔한 취약점은 접근 제어 누락이다."* 보안의 현자가 설명합니다. *"관리자만 써야 할 함수를 누구나 호출할 수 있는 것이지."*

## 당신의 임무

아래 컨트랙트에는 \`admin\` 주소가 저장되어 있지만 특권 함수에서 \`require_auth()\`를 전혀 사용하지 않습니다. 올바른 접근 제어를 추가하세요.

취약한 코드의 문제:
- 정의만 되고 한 번도 확인되지 않는 \`ADMIN\` 상수
- 누구나 호출할 수 있는 \`set_fee\`와 \`pause\` 함수
- 어디에도 없는 \`require_auth()\` 호출

고치는 방법:
1. \`set_fee\`와 \`pause\`에 \`require_auth()\` 검사를 추가합니다
2. 인증을 확인하기 전에 스토리지에서 관리자 주소를 읽습니다

## 배우게 될 내용

- 접근 제어 취약점 찾아내기
- \`require_auth()\`를 올바른 위치에 넣기
- 관리자 전용 함수 패턴
- 심층 방어 원칙

## 핵심 개념

\`\`\`rust
// Correct access control
let admin: Address = env.storage().instance().get(&ADMIN).unwrap();
admin.require_auth();

// Now perform privileged operation
env.storage().instance().set(&FEE, &new_fee);
\`\`\``,
        learningGoal: 'require_auth() 검사를 추가해 누락된 접근 제어 고치기',
        hints: [
            'set_fee에서: 스토리지에서 ADMIN을 읽어 admin.require_auth()를 호출하세요',
            'pause에서: 스토리지에서 ADMIN을 읽어 admin.require_auth()를 호출하세요',
            'init 함수는 문제가 없습니다. 이미 관리자를 올바르게 저장합니다',
        ],
    },
    'standalone-storage-dojo': {
        title: '스토리지 도장',
        story: `# 🥋 스토리지 도장

캠페인 경로 밖에 있는 조용한 수련장, **스토리지 도장**에 오신 것을 환영합니다.

*"복잡한 프로토콜을 익히기 전에, 기본기가 몸에 밸 때까지 수련하라."* 도장의 사범이 말합니다.

## 당신의 임무

값 하나를 저장하고 꺼낼 수 있는 최소한의 스토리지 컨트랙트를 만드세요:

- \`set_value\`: 고정된 키에 \`u32\`를 저장합니다
- \`get_value\`: 저장된 값을 가져옵니다(비어 있으면 기본값은 \`0\`)

## 배우게 될 내용

- \`env.storage().instance().set(&key, &value)\`: 쓰기
- \`env.storage().instance().get(&key).unwrap_or(0)\`: 기본값과 함께 읽기
- 스토리지 키를 위한 \`symbol_short!\` 매크로

## 핵심 개념

\`\`\`rust
const VALUE: Symbol = symbol_short!("VALUE");
env.storage().instance().set(&VALUE, &value);
env.storage().instance().get(&VALUE).unwrap_or(0)
\`\`\``,
        learningGoal: 'u32 값을 저장하고 읽으며 기본 인스턴스 스토리지 연습하기',
        hints: [
            '맨 위에 `const VALUE: Symbol = symbol_short!("VALUE");`를 정의하세요',
            'set_value에서: `env.storage().instance().set(&VALUE, &value)`',
            'get_value에서: `env.storage().instance().get(&VALUE).unwrap_or(0)`',
        ],
    },
    'standalone-auth-guard': {
        title: '권한 방어 훈련',
        story: `# 🛡️ 권한 방어 훈련

권한 부여를 익히는 독립 훈련장, **경비 초소**로 들어오세요.

*"모든 상태 변경은 누가 요청했는지 증명해야 한다."* 경비대장이 경고합니다.

## 당신의 임무

\`require_auth\`로 특권 작업을 지키는 컨트랙트를 만드세요:

- \`init\`: 관리자 주소를 저장합니다
- \`protected_action\`: 호출자의 인증을 요구하고 \`DONE\` 플래그를 \`true\`로 바꿉니다
- \`is_done\`: 플래그가 설정되었는지 반환합니다

## 배우게 될 내용

- 신원을 나타내는 \`Address\` 타입
- \`address.require_auth()\` 방어
- 불리언 플래그 저장과 확인

## 핵심 개념

\`\`\`rust
let admin: Address = env.storage().instance().get(&ADMIN).unwrap();
admin.require_auth();
env.storage().instance().set(&DONE, &true);
\`\`\``,
        learningGoal: '보호된 상태 변경을 require_auth로 지키는 연습하기',
        hints: [
            'init에서 관리자를 저장하세요: `env.storage().instance().set(&ADMIN, &admin)`',
            'protected_action에서: `user.require_auth()`로 호출자를 인증하세요',
            '플래그 설정: `env.storage().instance().set(&DONE, &true)`',
        ],
    },
    'standalone-vector-lab': {
        title: '벡터 연구소',
        story: `# 🧪 벡터 연구소

Soroban에서 가장 유연한 컬렉션을 직접 다뤄 보는 작업장, **벡터 연구소**로 들어오세요.

*"벡터는 여럿을 담고, 여럿을 정렬하고, 여럿을 돌려준다."* 연구소 기술자가 말합니다.

## 당신의 임무

벡터를 만들고 살펴보는 컨트랙트를 만드세요:

- \`make_sequence\`: \`[1, 2, 3]\`이 담긴 \`Vec<u32>\`를 반환합니다
- \`get_length\`: \`Vec<u32>\`를 받아 길이를 \`u32\`로 반환합니다

## 배우게 될 내용

- \`Vec\` 타입과 \`vec![&env, ...]\` 매크로
- 길이를 구하는 \`Vec::len()\`
- 함수 사이에 벡터 전달하기

## 핵심 개념

\`\`\`rust
use soroban_sdk::{vec, Vec};
vec![&env, 1u32, 2u32, 3u32]
vals.len()
\`\`\``,
        learningGoal: 'Vec<u32> 컬렉션을 만들고 살펴보는 연습하기',
        hints: [
            '`vec![&env, 1u32, 2u32, 3u32]`로 수열을 만드세요',
            'get_length의 시그니처: `pub fn get_length(env: Env, vals: Vec<u32>) -> u32`',
            '길이는 `vals.len()`으로 반환하세요',
        ],
    },
};
