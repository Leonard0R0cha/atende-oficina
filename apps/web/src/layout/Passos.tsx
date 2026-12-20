import { CalendarDays, MonitorCheck, Smartphone } from 'lucide-react';

const PASSOS = [
  { Icone: Smartphone, texto: 'No celular, escolha um cliente e pergunte do carro, de preço ou peça um horário.' },
  { Icone: CalendarDays, texto: 'O assistente consulta as ordens de serviço e a agenda reais para responder.' },
  { Icone: MonitorCheck, texto: 'No painel, o atendente acompanha tudo ao vivo e pode assumir a conversa.' },
];

export function Passos() {
  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {PASSOS.map(({ Icone, texto }, i) => (
        <li key={texto} className="flex items-center gap-4 rounded-2xl bg-white px-5 py-3.5 shadow-sm ring-1 ring-stone-200/70">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-marca-800 text-sm font-bold text-white">{i + 1}</span>
          <Icone className="size-7 shrink-0 text-marca-700" aria-hidden />
          <p className="text-sm text-stone-700">{texto}</p>
        </li>
      ))}
    </ol>
  );
}
