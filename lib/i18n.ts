/** Category keys mirror lib/board.ts. */
export type Lang = "es" | "en";

export const CATEGORY_KEYS = [
  "personPlaceAnimal",
  "object",
  "action",
  "difficult",
  "allPlay",
] as const;

type CategoryMap = Record<(typeof CATEGORY_KEYS)[number], string>;

export interface Strings {
  appName: string;
  categories: CategoryMap;
  setup: {
    title: string;
    mode: string;
    modeRoom: string;
    modeSolo: string;
    teams: string;
    teamColor: string;
    teamDefault: string;
    players: string;
    playersHint: string;
    timer: string;
    timerSeconds: string;
    dice: string;
    diceOne: string;
    diceTwo: string;
    maxTurns: string;
    maxTurnsInfinite: string;
    salida: string;
    salidaOn: string;
    salidaOff: string;
    language: string;
    advanced: string;
    start: string;
    invalid: string;
    showCanvas: string;
  };
  board: {
    start: string;
    finish: string;
    teams: string;
  };
  turn: {
    yourTurn: string;
    drawer: string;
    drawSquare: string;
    rollFirst: string;
    roll: string;
    rollResult: string;
    advance: string;
    correct: string;
    giveUp: string;
    timeLeft: string;
    timeUp: string;
    changeWord: string;
    changeWordConfirm: string;
    changeWordYes: string;
    changeWordNo: string;
    allPlay: string;
    allPickTeam: string;
    nobody: string;
    turnPassed: string;
    wonTurn: string;
    passScreen: string;
    passScreenHint: string;
    ready: string;
    lookCard: string;
    eraser: string;
    undo: string;
    clear: string;
    customColor: string;
    wordWas: string;
    continue: string;
  };
  card: {
    title: string;
    drawWord: string;
    youDraw: string;
    change: string;
    joined: string;
    joinTitle: string;
    joinButton: string;
    codeLabel: string;
    waiting: string;
    rolling: string;
    roomEnded: string;
  };
  end: {
    winner: string;
    gameOver: string;
    endGame: string;
    newGame: string;
    endGameConfirm: string;
    confirmYes: string;
    confirmNo: string;
    skipTurn: string;
    skipTurnConfirm: string;
    skipYes: string;
  };
  room: {
    code: string;
    joinUrl: string;
    copy: string;
    copied: string;
    copyFailed: string;
    openCard: string;
    notFound: string;
    unavailable: string;
  };
  cheat: {
    title: string;
    tapSquare: string;
    cancel: string;
  };
}

const es: Strings = {
  appName: "Pictionary",
  categories: {
    personPlaceAnimal: "Persona/Animal/Lugar",
    object: "Objeto",
    action: "Acción",
    difficult: "Difícil",
    allPlay: "Todos Juegan",
  },
  setup: {
    title: "Configuración",
    mode: "Modo de juego",
    modeRoom: "Sala (dos dispositivos)",
    modeSolo: "Individual (una pantalla)",
    teams: "Equipos",
    teamColor: "Color",
    teamDefault: "Equipo",
    players: "Jugadores",
    playersHint: "Nombres separados por coma (opcional)",
    timer: "Tiempo por turno",
    timerSeconds: "segundos",
    dice: "Dados",
    diceOne: "1 dado",
    diceTwo: "2 dados (suma)",
    maxTurns: "Máx. turnos ganados seguidos",
    maxTurnsInfinite: "Sin límite",
    salida: "Regla de salida",
    salidaOn: "Activada: tras perder el turno, ganas tu casilla sin tirar",
    salidaOff: "Desactivada: siempre se tira el dado antes de dibujar",
    language: "Idioma",
    advanced: "Opciones avanzadas",
    start: "Empezar a jugar",
    invalid: "Revisa los valores: equipos 2–4, tiempo 15–300 s.",
    showCanvas: "Mostrar lienzo para dibujar",
  },
  board: {
    start: "SALIDA",
    finish: "META",
    teams: "Equipos",
  },
  turn: {
    yourTurn: "Turno de",
    drawer: "Te toca dibujar a",
    drawSquare: "Casilla a dibujar",
    rollFirst: "Tira el dado para saber tu casilla",
    roll: "Tirar dado",
    rollResult: "Resultado",
    advance: "Avanzar",
    correct: "¡Acertaron!",
    giveUp: "Pasar turno",
    timeLeft: "Tiempo",
    timeUp: "¡Tiempo agotado!",
    changeWord: "Cambiar palabra",
    changeWordConfirm: "¿Cambiar la palabra por otra de la misma categoría?",
    changeWordYes: "Cambiar",
    changeWordNo: "Cancelar",
    allPlay: "Todos Juegan",
    allPickTeam: "¿Qué equipo acertó primero?",
    nobody: "Nadie acertó",
    turnPassed: "Turno pasado",
    wonTurn: "¡Acertado! Tira el dado",
    lookCard: "Todos Juegan: la palabra está en la tarjeta",
    passScreen: "Pantalla de pase",
    passScreenHint: "Pasa el dispositivo al dibujante. Toca para continuar.",
    ready: "Listo",
    eraser: "Borrador",
    undo: "Deshacer",
    clear: "Limpiar",
    customColor: "Color personalizado",
    wordWas: "La palabra era:",
    continue: "Continuar",
  },
  card: {
    title: "Tarjeta del dibujante",
    drawWord: "Palabra",
    youDraw: "Te toca dibujar",
    change: "Cambiar palabra",
    joined: "Conectado a la sala",
    joinTitle: "Unirse a la sala",
    joinButton: "Unirse",
    codeLabel: "Código de sala",
    waiting: "Esperando la palabra…",
    rolling: "¡Tiran el dado!",
    roomEnded: "La partida terminó",
  },
  end: {
    winner: "¡{name} gana!",
    gameOver: "Fin del juego",
    endGame: "Terminar juego",
    newGame: "Nueva partida",
    endGameConfirm: "¿Terminar el juego? Se borrará la partida.",
    confirmYes: "Terminar",
    confirmNo: "Seguir jugando",
    skipTurn: "Cambiar turno",
    skipTurnConfirm: "¿Cambiar el turno? Pasará al siguiente equipo.",
    skipYes: "Cambiar",
  },
  room: {
    code: "Código de sala",
    joinUrl: "Enlace para la tarjeta",
    copy: "Copiar enlace",
    copied: "¡Copiado!",
    copyFailed: "No se pudo copiar: comparte el enlace de arriba",
    openCard: "Abrir tarjeta",
    notFound: "Sala no encontrada",
    unavailable: "Las salas requieren configurar el almacenamiento (KV).",
  },
  cheat: {
    title: "Colocar equipos",
    tapSquare: "Toca la casilla donde está {name}",
    cancel: "Cancelar",
  },
};

const en: Strings = {
  appName: "Pictionary",
  categories: {
    personPlaceAnimal: "Person/Place/Animal",
    object: "Object",
    action: "Action",
    difficult: "Difficult",
    allPlay: "All Play",
  },
  setup: {
    title: "Setup",
    mode: "Game mode",
    modeRoom: "Room (two devices)",
    modeSolo: "Solo (single screen)",
    teams: "Teams",
    teamColor: "Color",
    teamDefault: "Team",
    players: "Players",
    playersHint: "Comma-separated names (optional)",
    timer: "Time per turn",
    timerSeconds: "seconds",
    dice: "Dice",
    diceOne: "1 die",
    diceTwo: "2 dice (sum)",
    maxTurns: "Max consecutive winning turns",
    maxTurnsInfinite: "No limit",
    salida: "Salida rule",
    salidaOn: "On: after a lost turn, win your current square without rolling",
    salidaOff: "Off: always roll before drawing",
    language: "Language",
    advanced: "Advanced options",
    start: "Start game",
    invalid: "Check the values: teams 2–4, time 15–300 s.",
    showCanvas: "Show the drawing canvas",
  },
  board: {
    start: "START",
    finish: "FINISH",
    teams: "Teams",
  },
  turn: {
    yourTurn: "Turn",
    drawer: "Drawing",
    drawSquare: "Square to draw",
    rollFirst: "Roll the die to learn your square",
    roll: "Roll",
    rollResult: "Result",
    advance: "Advance",
    correct: "Correct!",
    giveUp: "Pass turn",
    timeLeft: "Time",
    timeUp: "Time is up!",
    changeWord: "Change word",
    changeWordConfirm: "Change the word for another one of the same category?",
    changeWordYes: "Change",
    changeWordNo: "Cancel",
    allPlay: "All Play",
    allPickTeam: "Which team answered first?",
    nobody: "Nobody got it",
    turnPassed: "Turn passed",
    wonTurn: "Correct! Roll the dice",
    lookCard: "All Play: the word is on the card",
    passScreen: "Pass screen",
    passScreenHint: "Hand the device to the drawer. Tap to continue.",
    ready: "Ready",
    eraser: "Eraser",
    undo: "Undo",
    clear: "Clear",
    customColor: "Custom color",
    wordWas: "The word was:",
    continue: "Continue",
  },
  card: {
    title: "Drawer card",
    drawWord: "Word",
    youDraw: "You draw",
    change: "Change word",
    joined: "Joined room",
    joinTitle: "Join a room",
    joinButton: "Join",
    codeLabel: "Room code",
    waiting: "Waiting for the word…",
    rolling: "They're rolling the dice!",
    roomEnded: "The game has ended",
  },
  end: {
    winner: "{name} wins!",
    gameOver: "Game over",
    endGame: "End game",
    newGame: "New game",
    endGameConfirm: "End the game? The match will be cleared.",
    confirmYes: "End it",
    confirmNo: "Keep playing",
    skipTurn: "Skip turn",
    skipTurnConfirm: "Skip this turn? It passes to the next team.",
    skipYes: "Skip",
  },
  room: {
    code: "Room code",
    joinUrl: "Card link",
    copy: "Copy link",
    copied: "Copied!",
    copyFailed: "Couldn't copy — share the link above",
    openCard: "Open card",
    notFound: "Room not found",
    unavailable: "Rooms require storage (KV) configuration.",
  },
  cheat: {
    title: "Place teams",
    tapSquare: "Tap the square where {name} stands",
    cancel: "Cancel",
  },
};

const STRINGS: Record<Lang, Strings> = { es, en };

export function t(lang: Lang): Strings {
  return STRINGS[lang] ?? STRINGS.es;
}
