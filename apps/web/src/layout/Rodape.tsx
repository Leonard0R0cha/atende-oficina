import { ShieldCheck } from 'lucide-react';

export function Rodape({ repo }: { repo?: string }) {
  return (
    <footer className="mt-6 bg-marca-900 text-sm text-white/85">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 px-5 py-3.5">
        <p className="flex items-center gap-2">
          <ShieldCheck className="size-4" aria-hidden />
          Demonstração com dados fictícios · nenhuma mensagem sai para o WhatsApp de verdade
        </p>
        <p>
          Feito por{' '}
          <a href="https://www.linkedin.com/in/leonardor0cha/" className="font-medium text-white underline-offset-2 hover:underline">
            Leonardo Rocha
          </a>
          {repo && (
            <>
              {' · '}
              <a href={repo} className="font-medium text-white underline-offset-2 hover:underline">
                código
              </a>
            </>
          )}
        </p>
      </div>
    </footer>
  );
}
