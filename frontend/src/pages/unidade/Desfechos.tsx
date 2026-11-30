import { useState, useEffect, useCallback, useId } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { RefreshCw, Phone, Baby, CalendarCheck, AlertTriangle, Pencil, Trash2, X, Check, Plus, Mail, GraduationCap, Wallet, MapPin, Scale, Clock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "../../App";
import { useEventosLead } from "../../hooks/useEventosLead";
import { useDesfechoUrgencia, DIAS_URGENCIA } from "../../hooks/useDesfechoUrgencia";
import { DESFECHOS, DESFECHO_BADGE, desfechoLabel, MESES, STAGE_LABEL } from "../../types";
import type { LeadCRM, EventoLead, DesfechoTipo } from "../../types";
import { Button } from "../../components/ui/button";
import { LeadDetalhes, EmailLinha } from "../../components/LeadDetalhes";
import { fetchEmailsAgenda, chaveTelefone } from "../../lib/agenda";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../components/ui/dialog";

// soNaoFechou: só aparecem quando o desfecho é "Não fechou"
const MOTIVOS: { grupo: string; icon: LucideIcon; itens: string[]; soNaoFechou?: string[] }[] = [
  { grupo: "Valor", icon: Wallet, itens: [
    "Mensalidade acima do orçamento",
    "Matrícula/taxa inicial acima do orçamento",
    "Concorrente apresentou menor preço",
    "Família solicitou desconto",
    "Momento financeiro da família",
  ], soNaoFechou: [
    "Não percebeu valor compatível com o investimento",
  ] },
  { grupo: "Distância", icon: MapPin, itens: [
    "Unidade distante da residência",
    "Unidade distante do trabalho",
    "Trânsito/tempo de deslocamento",
    "Horário de funcionamento não atende",
  ] },
  { grupo: "Concorrência", icon: Scale, itens: [
    "Ainda visitará outras escolas",
    "Está comparando Fadelito com concorrentes",
    "Preferiu outra escola",
    "Já matriculou em outra escola",
    "Outro responsável ainda precisa decidir",
  ], soNaoFechou: [
    "Permaneceu / renovou na escola atual",
  ] },
  { grupo: "Timing", icon: Clock, itens: [
    "Matrícula não é prioridade neste momento",
    "Pretende decidir em até 30 dias",
    "Pretende decidir em 31–60 dias",
    "Interesse apenas para próximo semestre/ano",
    "Estava apenas pesquisando",
  ] },
];

const TIPOS_COM_MOTIVO: (DesfechoTipo | "")[] = ["em_negociacao", "nao_fechou"];

const prefixo = (motivo: string) => `• ${motivo}`;

function gruposDoTipo(tipo: DesfechoTipo | "") {
  if (!TIPOS_COM_MOTIVO.includes(tipo)) return [];
  return MOTIVOS.map((g) => ({
    ...g,
    itens: tipo === "nao_fechou" ? [...g.itens, ...(g.soNaoFechou ?? [])] : g.itens,
  }));
}

// Separa a observação em linhas de motivo (visíveis pra este tipo) e texto livre
function separar(tipo: DesfechoTipo | "", observacao: string) {
  const visiveis = new Set(gruposDoTipo(tipo).flatMap((g) => g.itens.map(prefixo)));
  const linhas = observacao.split("\n");
  return {
    motivos: linhas.filter((l) => visiveis.has(l)),
    texto: linhas.filter((l) => !visiveis.has(l)).join("\n"),
  };
}

function juntar(motivos: string[], texto: string) {
  return texto ? [...motivos, texto].join("\n") : motivos.join("\n");
}

// Texto livre da observação. Obrigatório só quando nenhum motivo foi marcado.
function ObservacaoInput({ tipo, observacao, onChange, placeholder }: {
  tipo: DesfechoTipo | "";
  observacao: string;
  onChange: (observacao: string) => void;
  placeholder: string;
}) {
  const { motivos, texto } = separar(tipo, observacao);
  const faltando = !!tipo && !observacao.trim();
  return (
    <textarea
      className={`mt-2 w-full rounded-md border p-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary-500 ${
        faltando ? "border-red-400" : "border-gray-300"
      }`}
      rows={3}
      placeholder={
        motivos.length > 0
          ? "Observação (opcional) — detalhe se quiser"
          : TIPOS_COM_MOTIVO.includes(tipo)
          ? "Marque um motivo acima ou descreva aqui"
          : placeholder
      }
      value={texto}
      onChange={(e) => onChange(juntar(motivos, e.target.value))}
    />
  );
}

// ponytail: motivos viram linhas "• ..." dentro da observação — sem coluna nova, CRM recebe junto.
// Se o marketing precisar de relatório por motivo, migrar pra coluna motivos text[].
function MotivosChips({ tipo, observacao, onChange }: {
  tipo: DesfechoTipo | "";
  observacao: string;
  onChange: (observacao: string) => void;
}) {
  const tituloId = useId();
  if (!TIPOS_COM_MOTIVO.includes(tipo)) return null;
  const grupos = gruposDoTipo(tipo);
  const { motivos, texto } = separar(tipo, observacao);
  const marcados = new Set(motivos);
  const total = motivos.length;

  function toggle(motivo: string) {
    const linha = prefixo(motivo);
    onChange(juntar(marcados.has(linha) ? motivos.filter((l) => l !== linha) : [...motivos, linha], texto));
  }
  function limpar() {
    onChange(texto);
  }

  return (
    <div role="group" aria-labelledby={tituloId} className="mt-3 rounded-xl border border-primary-100 bg-primary-50/60 p-3 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span id={tituloId} className="text-sm font-semibold text-ink">
          {tipo === "nao_fechou" ? "Por que não fechou?" : "O que está pesando na decisão?"}
        </span>
        <span className="text-xs text-gray-600">
          {total > 0 ? (
            <>
              <strong className="font-semibold text-primary-700">{total} {total === 1 ? "marcado" : "marcados"}</strong>
              {" · "}
              <button type="button" onClick={limpar} className="underline underline-offset-2 hover:text-gray-900">
                limpar
              </button>
            </>
          ) : (
            "Opcional · marque quantos quiser"
          )}
        </span>
      </div>

      <div className="mt-3 grid gap-x-5 gap-y-4 lg:grid-cols-2">
        {grupos.map(({ grupo, icon: Icon, itens }) => (
          <div key={grupo}>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary-700">
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {grupo}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {itens.map((m) => {
                const ativo = marcados.has(prefixo(m));
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={ativo}
                    onClick={() => toggle(m)}
                    className={
                      "inline-flex min-h-[32px] items-center gap-1 rounded-full border px-3 py-1 text-[13px] leading-tight text-left transition-colors " +
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1 " +
                      (ativo
                        ? "border-primary-500 bg-primary-500 font-medium text-white shadow-sm hover:bg-primary-600"
                        : "border-gray-300 bg-white text-gray-700 hover:border-primary-300 hover:bg-primary-50")
                    }
                  >
                    {ativo && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                    {m}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface LinhaState {
  tipo: DesfechoTipo | "";
  observacao: string;
}

interface EditState extends LinhaState {
  nome: string;
}

export default function Desfechos() {
  const { profile } = useAuth();
  const { loading, salvando, carregar, registrarDesfecho, editarDesfecho, removerDesfecho, descartarLead } = useEventosLead({
    unidadeId: profile!.id,
    unidadeNome: profile!.unidade_nome ?? "",
  });
  const { nuncaPreencheu, diasPendente: diasPendenteAntigo, visitasSemDesfecho, urgente } = useDesfechoUrgencia(
    profile?.id,
    profile?.unidade_nome
  );

  const [leads, setLeads] = useState<LeadCRM[]>([]);
  const [eventos, setEventos] = useState<Map<number, EventoLead>>(new Map());
  const [estado, setEstado] = useState<Record<number, LinhaState>>({});

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editEstado, setEditEstado] = useState<EditState>({ tipo: "", observacao: "", nome: "" });
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const [mesFiltro, setMesFiltro] = useState(""); // "" = todos; senão YYYY-MM

  // Modal "próximo passo" após registrar "Visitou"
  const [modalVisita, setModalVisita] = useState<{ lead: LeadCRM; observacao: string; tipo?: DesfechoTipo } | null>(null);

  // Modal "remover lead" (motivo é só desta ação, independente da observação do desfecho)
  const [modalRemover, setModalRemover] = useState<{ lead: LeadCRM; motivo: string } | null>(null);

  // Matrícula que não veio de nenhum sistema
  const [modalManual, setModalManual] = useState<{ nome: string; telefone: string; email: string; observacao: string } | null>(null);

  async function handleMatriculaManual() {
    if (!modalManual?.nome.trim()) return;
    // ponytail: id negativo (timestamp em segundos) evita coluna nova; cabe em integer até 2038
    const lead = { id: -Math.floor(Date.now() / 1000), name: modalManual.nome.trim(), phone: modalManual.telefone.trim() } as LeadCRM;
    const obs = modalManual.observacao.trim() || "Matrícula adicionada manualmente";
    if (await registrarDesfecho(lead, "matricula", obs, modalManual.email.trim() || undefined)) { setModalManual(null); await recarregar(); }
  }

  const recarregar = useCallback(async () => {
    const { leads, eventos } = await carregar();
    setLeads(leads);
    setEventos(eventos);
    const init: Record<number, LinhaState> = {};
    for (const l of leads) {
      const ev = eventos.get(l.id);
      init[l.id] = { tipo: ev?.tipo ?? "", observacao: ev?.observacao ?? "" };
    }
    setEstado(init);
    setEditandoId(null);
    setConfirmandoId(null);
  }, [carregar]);

  useEffect(() => { recarregar(); }, [recarregar]);
  const [emails, setEmails] = useState<Map<string, string>>(new Map());
  useEffect(() => { fetchEmailsAgenda().then(setEmails); }, []);

  function setLinha(leadId: number, patch: Partial<LinhaState>) {
    setEstado((prev) => ({ ...prev, [leadId]: { ...prev[leadId], ...patch } }));
  }

  async function handleSalvar(lead: LeadCRM) {
    const linha = estado[lead.id];
    if (!linha?.tipo) return;
    const ok = await registrarDesfecho(lead, linha.tipo, linha.observacao);
    if (ok) {
      if (linha.tipo === "visita_realizada") {
        setModalVisita({ lead, observacao: linha.observacao });
      } else {
        await recarregar();
      }
    }
  }

  async function handleConfirmarRemover() {
    if (!modalRemover || !modalRemover.motivo.trim()) return;
    const ok = await descartarLead(modalRemover.lead, modalRemover.motivo);
    if (ok) {
      setModalRemover(null);
      await recarregar();
    }
  }

  async function handleDecisaoModal(tipo: DesfechoTipo) {
    if (!modalVisita) return;
    const ok = await registrarDesfecho(modalVisita.lead, tipo, modalVisita.observacao);
    if (ok) { setModalVisita(null); await recarregar(); }
  }

  async function handleEditar(evento: EventoLead) {
    if (!editEstado.tipo) return;
    const ok = await editarDesfecho(evento, editEstado.tipo as DesfechoTipo, editEstado.observacao, editEstado.nome);
    if (ok) await recarregar();
  }

  async function handleRemover(evento: EventoLead) {
    const ok = await removerDesfecho(evento);
    if (ok) {
      await recarregar();
      // Garante remoção do estado mesmo se o Supabase ainda não propagou o delete
      setEventos((prev) => {
        const next = new Map(prev);
        next.delete(evento.crm_lead_id);
        return next;
      });
      setEstado((prev) => ({
        ...prev,
        [evento.crm_lead_id]: { tipo: "", observacao: "" },
      }));
    }
  }

  const realizados = Array.from(eventos.values()).sort(
    (a, b) => new Date(b.synced_at ?? b.created_at).getTime() - new Date(a.synced_at ?? a.created_at).getTime()
  );
  const pendingVisitas = realizados.filter((ev) => ev.tipo === "visita_realizada").length;
  // Leads que já têm evento registrado (qualquer tipo) saem da lista de aguardando
  // desfecho — inclusive "Visitou"/"Em negociação", cujo stage no CRM continua elegível
  // para permitir decisão futura, mas a atualização passa a ser feita em Desfechos Realizados.
  const leadsPendentes = leads.filter((l) => !eventos.has(l.id));
  const leadPorId = new Map(leads.map((l) => [l.id, l]));

  // Filtro de mês: pendentes pelo mês da visita (CRM); realizados pelo mês do registro.
  // ponytail: eventos_lead não guarda a data da visita — criar coluna data_visita se
  // precisar filtrar os realizados por ela.
  const mesVisita = (l: LeadCRM) => (l.visit_date ? format(new Date(l.visit_date), "yyyy-MM") : "");
  const mesesDisponiveis = [...new Set([...leadsPendentes.map(mesVisita), ...realizados.map((ev) => ev.data.slice(0, 7))])]
    .filter(Boolean).sort().reverse();
  const pendentesFiltrados = mesFiltro ? leadsPendentes.filter((l) => mesVisita(l) === mesFiltro) : leadsPendentes;
  const realizadosFiltrados = mesFiltro ? realizados.filter((ev) => ev.data.startsWith(mesFiltro)) : realizados;

  return (
    <div className="max-w-5xl space-y-8">
      {/* ── Banner de atenção — urgência e pendências compartilham um único aviso,
          pra não empilhar dois banners na tela que a unidade abre todo dia útil. ── */}
      {(urgente || pendingVisitas > 0) && (
        <div
          className={`rounded-xl px-4 py-3 flex items-start gap-3 border ${
            urgente ? "bg-red-50 border-red-300" : "bg-amber-50 border-amber-300"
          }`}
        >
          <AlertTriangle className={`h-4 w-4 flex-shrink-0 mt-0.5 ${urgente ? "text-red-600" : "text-amber-600"}`} />
          <div className={`text-sm space-y-1 ${urgente ? "text-red-800" : "text-amber-800"}`}>
            {urgente && (
              <p>
                <strong>Urgência:</strong>{" "}
                {nuncaPreencheu
                  ? "esta unidade ainda não registrou nenhum Desfecho de Visitas."
                  : (diasPendenteAntigo ?? 0) >= DIAS_URGENCIA
                  ? `há um "Visitou" pendente de decisão há ${diasPendenteAntigo} dia${diasPendenteAntigo === 1 ? "" : "s"} sem atualização.`
                  : `há ${visitasSemDesfecho} visita${visitasSemDesfecho === 1 ? "" : "s"} nova${visitasSemDesfecho === 1 ? "" : "s"} ainda sem nenhum desfecho registrado.`}
              </p>
            )}
            {pendingVisitas > 0 && (
              <p>
                <strong>{pendingVisitas} lead{pendingVisitas > 1 ? "s" : ""}</strong>{" "}
                com "Visitou" aguarda{pendingVisitas > 1 ? "m" : ""} decisão de desfecho — atualize abaixo em{" "}
                <strong>Desfechos Realizados</strong>.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── Aguardando desfecho ── */}
      <div>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Desfecho das Visitas</h1>
            <p className="text-gray-500 text-sm mt-1">
              {profile?.unidade_nome} — aponte quem visitou, matriculou ou não fechou.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-gray-600">
              Mês
              <select
                className="h-10 rounded-md border border-gray-300 bg-white px-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-500"
                value={mesFiltro}
                onChange={(e) => setMesFiltro(e.target.value)}
              >
                <option value="">Todos os meses</option>
                {mesesDisponiveis.map((ym) => (
                  <option key={ym} value={ym}>{MESES[Number(ym.slice(5, 7)) - 1]} de {ym.slice(0, 4)}</option>
                ))}
              </select>
            </label>
            <Button onClick={() => setModalManual({ nome: "", telefone: "", email: "", observacao: "" })}>
              <Plus className="h-4 w-4" />
              Adicionar matrícula
            </Button>
            <Button variant="outline" onClick={recarregar} disabled={loading}>
              <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
              Atualizar
            </Button>
          </div>
        </div>

        {loading && leadsPendentes.length === 0 ? (
          <div className="card p-12 text-center text-gray-500">
            Carregando leads do CRM...
          </div>
        ) : pendentesFiltrados.length === 0 ? (
          <div className="card p-12 text-center">
            <CalendarCheck className="h-12 w-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500">
              {mesFiltro ? "Nenhuma visita deste mês aguardando desfecho." : "Nenhum lead aguardando desfecho nesta unidade no momento."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendentesFiltrados.map((lead) => {
              const linha = estado[lead.id] ?? { tipo: "", observacao: "" };
              const isSalvando = salvando === lead.id;
              return (
                <div key={lead.id} className="card p-5">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="min-w-[200px]">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-gray-900">{lead.name}</span>
                        <span className="text-xs rounded-full bg-gray-100 text-gray-600 px-2 py-0.5">
                          {STAGE_LABEL[lead.stage] ?? lead.stage}
                        </span>
                        {lead.no_show_count > 0 && (
                          <span className="text-xs rounded-full bg-red-100 text-red-700 px-2 py-0.5 flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            {lead.no_show_count} falta(s)
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-col gap-0.5 text-xs text-gray-500">
                        {lead.child_name && (
                          <span className="flex items-center gap-1">
                            <Baby className="h-3 w-3" />
                            {lead.child_name}{lead.child_age != null && ` — ${lead.child_age} anos`}
                          </span>
                        )}
                        {lead.phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="h-3 w-3" />{lead.phone}
                          </span>
                        )}
                        {emails.get(chaveTelefone(lead.phone)) && <EmailLinha email={emails.get(chaveTelefone(lead.phone))!} />}
                        {lead.visit_date && (
                          <span className="flex items-center gap-1">
                            <CalendarCheck className="h-3 w-3" />
                            {format(new Date(lead.visit_date), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 min-w-[260px]">
                      <div className="flex flex-wrap gap-2">
                        {DESFECHOS.map((d) => (
                          <button
                            key={d.value}
                            type="button"
                            onClick={() => setLinha(lead.id, { tipo: d.value })}
                            className={
                              "px-3 py-1.5 rounded-md text-sm font-medium border transition-colors " +
                              (linha.tipo === d.value
                                ? "bg-primary-500 text-white border-primary-500"
                                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50")
                            }
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                      <MotivosChips
                        tipo={linha.tipo}
                        observacao={linha.observacao}
                        onChange={(observacao) => setLinha(lead.id, { observacao })}
                      />
                      <ObservacaoInput
                        tipo={linha.tipo}
                        observacao={linha.observacao}
                        onChange={(observacao) => setLinha(lead.id, { observacao })}
                        placeholder="Observação obrigatória — ex: matriculou turma Jardim, voltaria em agosto, achou caro..."
                      />
                    </div>

                    <div className="flex flex-col items-stretch gap-1.5">
                      <Button
                        onClick={() => handleSalvar(lead)}
                        disabled={!linha.tipo || !linha.observacao.trim() || isSalvando}
                      >
                        {isSalvando ? "Salvando..." : "Registrar"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Use quando este lead na verdade é de outra unidade"
                        onClick={() => setModalRemover({ lead, motivo: "" })}
                        disabled={isSalvando}
                      >
                        Remover
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Modal: próximo passo após "Visitou" ── */}
      <Dialog open={!!modalVisita} onOpenChange={(open) => { if (!open) { setModalVisita(null); recarregar(); } }}>
        <DialogContent className={modalVisita?.tipo ? "max-w-2xl max-h-[90vh] overflow-y-auto" : "max-w-sm"}>
          <DialogHeader>
            <DialogTitle>E agora, qual o próximo passo?</DialogTitle>
            <DialogDescription>
              Visita de <strong>{modalVisita?.lead.name}</strong> registrada.
              Se já souber o resultado, selecione abaixo — senão, feche e atualize depois.
            </DialogDescription>
          </DialogHeader>
          {modalVisita?.tipo ? (
            <div className="flex flex-col gap-2 mt-2">
              <span className="text-sm font-semibold text-gray-700">{desfechoLabel(modalVisita.tipo)}</span>
              <MotivosChips
                tipo={modalVisita.tipo}
                observacao={modalVisita.observacao}
                onChange={(observacao) => setModalVisita((prev) => (prev ? { ...prev, observacao } : prev))}
              />
              <ObservacaoInput
                tipo={modalVisita.tipo}
                observacao={modalVisita.observacao}
                onChange={(observacao) => setModalVisita((prev) => (prev ? { ...prev, observacao } : prev))}
                placeholder="Observação obrigatória"
              />
              <div className="flex gap-2">
                <Button
                  onClick={() => handleDecisaoModal(modalVisita.tipo!)}
                  disabled={!modalVisita.observacao.trim() || salvando !== null}
                >
                  {salvando !== null ? "Salvando..." : "Confirmar"}
                </Button>
                <Button variant="outline" onClick={() => setModalVisita((prev) => (prev ? { ...prev, tipo: undefined } : prev))}>
                  Voltar
                </Button>
              </div>
            </div>
          ) : (
          <div className="flex flex-col gap-2 mt-2">
            {DESFECHOS.filter((d) => d.value !== "visita_realizada").map((d) => (
              <button
                key={d.value}
                onClick={() =>
                  TIPOS_COM_MOTIVO.includes(d.value)
                    ? setModalVisita((prev) => (prev ? { ...prev, tipo: d.value } : prev))
                    : handleDecisaoModal(d.value)
                }
                disabled={salvando !== null}
                className={`w-full px-4 py-3 rounded-lg text-sm font-semibold border-2 transition-colors disabled:opacity-50 ${
                  d.value === "matricula"
                    ? "border-green-400 text-green-700 hover:bg-green-50"
                    : d.value === "em_negociacao"
                    ? "border-yellow-400 text-yellow-700 hover:bg-yellow-50"
                    : "border-red-300 text-red-600 hover:bg-red-50"
                }`}
              >
                {salvando !== null ? "Salvando..." : d.label}
              </button>
            ))}
            <button
              onClick={() => { setModalVisita(null); recarregar(); }}
              className="mt-1 text-sm text-gray-400 hover:text-gray-600 text-center py-2"
            >
              Deixar em aberto por enquanto
            </button>
          </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Modal: remover lead que não é desta unidade ── */}
      <Dialog open={!!modalRemover} onOpenChange={(open) => { if (!open) setModalRemover(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Remover lead do desfecho</DialogTitle>
            <DialogDescription>
              <strong>{modalRemover?.lead.name}</strong> vai sair da lista de desfechos desta unidade.
              Descreva o motivo (ex.: "visitou a unidade Moema, não esta").
            </DialogDescription>
          </DialogHeader>
          <textarea
            className="mt-2 w-full rounded-md border border-gray-300 p-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary-500"
            rows={3}
            placeholder="Motivo da remoção — obrigatório"
            value={modalRemover?.motivo ?? ""}
            onChange={(e) => setModalRemover((prev) => (prev ? { ...prev, motivo: e.target.value } : prev))}
          />
          <div className="flex gap-2 mt-2">
            <Button
              variant="destructive"
              onClick={handleConfirmarRemover}
              disabled={!modalRemover?.motivo.trim() || salvando !== null}
            >
              {salvando !== null ? "Removendo..." : "Remover"}
            </Button>
            <Button variant="outline" onClick={() => setModalRemover(null)}>
              Cancelar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Modal: matrícula manual ── */}
      <Dialog open={!!modalManual} onOpenChange={(open) => { if (!open) setModalManual(null); }}>
        <DialogContent className="max-w-md overflow-hidden p-0">
          <form onSubmit={(e) => { e.preventDefault(); handleMatriculaManual(); }}>
            <div className="flex items-start gap-4 border-b border-gray-100 px-6 pb-5 pt-6 pr-12">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-green-100 text-green-700">
                <GraduationCap className="h-5 w-5" aria-hidden />
              </span>
              <DialogHeader className="gap-1 p-0 text-left">
                <DialogTitle className="text-lg font-bold text-gray-900">Adicionar matrícula</DialogTitle>
                <DialogDescription className="text-sm leading-relaxed text-gray-600">
                  Para quem matriculou sem passar pelo CRM. Fica registrada na unidade e não é enviada ao CRM.
                </DialogDescription>
              </DialogHeader>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div className="space-y-1.5">
                <label htmlFor="mm-nome" className="text-sm font-medium text-gray-800">
                  Nome do responsável <span className="text-red-600" aria-hidden>*</span>
                </label>
                <input
                  id="mm-nome"
                  autoFocus
                  required
                  autoComplete="off"
                  placeholder="Ex: Mariana Souza"
                  className="w-full h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 caret-primary-500 transition-colors hover:border-gray-400 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100"
                  value={modalManual?.nome ?? ""}
                  onChange={(e) => setModalManual((p) => (p ? { ...p, nome: e.target.value } : p))}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="mm-tel" className="flex items-baseline justify-between text-sm font-medium text-gray-800">
                  Telefone <span className="text-xs font-normal text-gray-500">opcional</span>
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden />
                  <input
                    id="mm-tel"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    placeholder="(11) 99999-9999"
                    className="w-full h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 caret-primary-500 transition-colors hover:border-gray-400 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100 pl-9 tabular-nums"
                    value={modalManual?.telefone ?? ""}
                    onChange={(e) => setModalManual((p) => (p ? { ...p, telefone: e.target.value } : p))}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="mm-email" className="flex items-baseline justify-between text-sm font-medium text-gray-800">
                  E-mail <span className="text-xs font-normal text-gray-500">opcional</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden />
                  <input
                    id="mm-email"
                    type="email"
                    autoComplete="off"
                    placeholder="nome@email.com"
                    className="w-full h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 caret-primary-500 transition-colors hover:border-gray-400 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100 pl-9"
                    value={modalManual?.email ?? ""}
                    onChange={(e) => setModalManual((p) => (p ? { ...p, email: e.target.value } : p))}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="mm-obs" className="flex items-baseline justify-between text-sm font-medium text-gray-800">
                  Observação <span className="text-xs font-normal text-gray-500">opcional</span>
                </label>
                <textarea
                  id="mm-obs"
                  rows={3}
                  placeholder="Ex: turma Jardim II, veio por indicação de outra família"
                  className="w-full h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 caret-primary-500 transition-colors hover:border-gray-400 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100 h-auto resize-none py-2.5 leading-relaxed"
                  value={modalManual?.observacao ?? ""}
                  onChange={(e) => setModalManual((p) => (p ? { ...p, observacao: e.target.value } : p))}
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-gray-100 bg-gray-50 px-6 py-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setModalManual(null)}>Cancelar</Button>
              <Button type="submit" disabled={!modalManual?.nome.trim() || salvando !== null}>
                <Check className="h-4 w-4" aria-hidden />
                {salvando !== null ? "Salvando..." : "Registrar matrícula"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Desfechos Realizados ── */}
      {realizados.length > 0 && (
        <div>
          <h2 className="mb-3 text-lg font-semibold text-gray-800">
            Desfechos Realizados <span className="text-sm font-normal text-gray-500">({realizadosFiltrados.length})</span>
          </h2>
          <div className="card overflow-hidden">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs text-gray-500 uppercase tracking-wide">
                  <th className="px-4 py-3 text-left font-semibold">Lead</th>
                  <th className="px-4 py-3 text-left font-semibold w-36">Desfecho</th>
                  <th className="px-4 py-3 text-left font-semibold">Observação</th>
                  <th className="px-4 py-3 text-left font-semibold w-28">Registrado</th>
                  <th className="px-4 py-3 w-24" />
                </tr>
              </thead>
              <tbody>
                {realizadosFiltrados.map((ev, i) => {
                  const isEditando = editandoId === ev.id;
                  const isConfirmando = confirmandoId === ev.id;
                  const isSalvando = salvando === ev.crm_lead_id;

                  return (
                    <tr key={ev.id} className={`border-b border-gray-100 last:border-0 ${i % 2 === 0 ? "bg-white" : "bg-gray-50"}`}>
                      {isEditando ? (
                        <td colSpan={5} className="px-4 py-4">
                          <div className="flex flex-col gap-3">
                            <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
                              Nome da visita
                              <input
                                className="w-full max-w-sm rounded-md border border-gray-300 p-2 text-sm font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-500"
                                value={editEstado.nome}
                                onChange={(e) => setEditEstado((s) => ({ ...s, nome: e.target.value }))}
                                placeholder="Nome completo"
                              />
                            </label>
                            <div className="flex flex-wrap gap-2">
                              {DESFECHOS.map((d) => (
                                <button
                                  key={d.value}
                                  type="button"
                                  onClick={() => setEditEstado((s) => ({ ...s, tipo: d.value }))}
                                  className={
                                    "px-3 py-1.5 rounded-md text-sm font-medium border transition-colors " +
                                    (editEstado.tipo === d.value
                                      ? "bg-primary-500 text-white border-primary-500"
                                      : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50")
                                  }
                                >
                                  {d.label}
                                </button>
                              ))}
                            </div>
                            <MotivosChips
                              tipo={editEstado.tipo}
                              observacao={editEstado.observacao}
                              onChange={(observacao) => setEditEstado((s) => ({ ...s, observacao }))}
                            />
                            <ObservacaoInput
                              tipo={editEstado.tipo}
                              observacao={editEstado.observacao}
                              onChange={(observacao) => setEditEstado((s) => ({ ...s, observacao }))}
                              placeholder="Observação obrigatória"
                            />
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                onClick={() => handleEditar(ev)}
                                disabled={!editEstado.tipo || !editEstado.observacao.trim() || !editEstado.nome.trim() || isSalvando}
                              >
                                <Check className="h-3.5 w-3.5" />
                                {isSalvando ? "Salvando..." : "Salvar"}
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => setEditandoId(null)}>
                                <X className="h-3.5 w-3.5" />
                                Cancelar
                              </Button>
                            </div>
                          </div>
                        </td>
                      ) : (
                        <>
                          <td className="px-4 py-3 font-medium text-gray-800">
                            <span className="inline-flex items-start gap-1">
                              {ev.nome ?? "—"}
                              <button
                                onClick={() => {
                                  setEditandoId(ev.id);
                                  setEditEstado({ tipo: ev.tipo, observacao: ev.observacao ?? "", nome: ev.nome ?? "" });
                                  setConfirmandoId(null);
                                }}
                                className="mt-0.5 text-gray-400 hover:text-primary-500 transition-colors"
                                title="Editar nome"
                                aria-label={`Editar nome de ${ev.nome ?? "lead"}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </span>
                            <LeadDetalhes lead={leadPorId.get(ev.crm_lead_id)} telefone={ev.telefone} email={ev.email ?? emails.get(chaveTelefone(leadPorId.get(ev.crm_lead_id)?.phone ?? ev.telefone))} />
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${DESFECHO_BADGE[ev.tipo]}`}>
                              {desfechoLabel(ev.tipo)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-600 whitespace-pre-wrap">{ev.observacao ?? "—"}</td>
                          <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                            {format(new Date(ev.synced_at ?? ev.created_at), "dd/MM HH:mm")}
                            {!ev.synced_at && ev.tipo !== "removido" && (
                              <span className="block text-amber-700" title="Será reenviado ao CRM na próxima atualização">CRM pendente</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {isConfirmando ? (
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="text-xs text-gray-500">Remover?</span>
                                <button
                                  onClick={() => handleRemover(ev)}
                                  disabled={isSalvando}
                                  className="text-xs text-red-600 font-semibold hover:underline disabled:opacity-50"
                                >
                                  {isSalvando ? "..." : "Sim"}
                                </button>
                                <button
                                  onClick={() => setConfirmandoId(null)}
                                  className="text-xs text-gray-400 hover:underline"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => {
                                    setEditandoId(ev.id);
                                    setEditEstado({ tipo: ev.tipo, observacao: ev.observacao ?? "", nome: ev.nome ?? "" });
                                    setConfirmandoId(null);
                                  }}
                                  className="text-gray-400 hover:text-primary-500 transition-colors"
                                  title="Editar"
                                  aria-label="Editar desfecho"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => { setConfirmandoId(ev.id); setEditandoId(null); }}
                                  className="text-gray-400 hover:text-red-500 transition-colors"
                                  title="Remover"
                                  aria-label="Remover desfecho"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
