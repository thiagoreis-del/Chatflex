import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardCopy, ExternalLink, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { quickMessagesQuery } from "@/modules/quick-messages/api";
import {
  createMarketplaceProduct,
  marketplaceListingsQuery,
  marketplaceProductsQuery,
} from "@/modules/marketplace/api";
import { filterQuickMessages } from "@/modules/quick-messages/components/QuickMessagePicker";
import type { AuthenticatedUser } from "@/shared/auth/types";
import { useSession } from "@/shared/auth/session-store";
import { PageHeader, QueryBoundary } from "@/shared/components";

const messengerUrl = "https://www.facebook.com/messages/t/";
const templates = ["availability", "interest", "pickup", "followUp"] as const;

export function MarketplacePage() {
  const { user } = useSession();
  if (!user) return null;
  return <ReplyWorkspace key={JSON.stringify([user.companyId, user.id])} user={user} />;
}

function ReplyWorkspace({ user }: { user: AuthenticatedUser }) {
  const { t } = useTranslation("marketplace");
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [copyStatus, setCopyStatus] = useState<"copied" | "copyFailed" | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const saved = useQuery(quickMessagesQuery(user.companyId, user.id));
  const storageKey = `chatbotflex:marketplace:${user.companyId}:${user.id}`;

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || "{}") as { draft?: string };
      if (stored.draft) setDraft(stored.draft);
    } catch {
      // Um rascunho inválido não impede o uso do módulo.
    }
  }, [storageKey]);

  const saveDraft = () => {
    localStorage.setItem(storageKey, JSON.stringify({ draft }));
    setCopyStatus("copied");
  };

  const insert = (text: string) => {
    setDraft((current) => (current.trim() ? `${current.trimEnd()}\n\n${text}` : text));
    setCopyStatus(null);
    editor.current?.focus();
  };

  const copy = async () => {
    if (!draft.trim()) return;
    try {
      await navigator.clipboard.writeText(draft.trim());
      setCopyStatus("copied");
    } catch {
      editor.current?.focus();
      editor.current?.select();
      setCopyStatus("copyFailed");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={saveDraft} disabled={!draft.trim()}>
              Salvar rascunho
            </Button>
            <Button asChild>
              <a href={messengerUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" aria-hidden />
                {t("openMessenger")}
              </a>
            </Button>
          </div>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
          <div className="space-y-2">
            <Label htmlFor="marketplace-reply">{t("draft.label")}</Label>
            <Textarea
              id="marketplace-reply"
              ref={editor}
              className="min-h-44 resize-y"
              placeholder={t("draft.placeholder")}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                setCopyStatus(null);
              }}
              aria-describedby="marketplace-reply-help"
            />
            <p id="marketplace-reply-help" className="text-sm text-muted-foreground">
              Copie a resposta e abra a conversa original no Messenger para enviar com segurança.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => void copy()} disabled={!draft.trim()}>
              <ClipboardCopy className="size-4" aria-hidden />
              {t("draft.copy")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={!draft}
              onClick={() => {
                setDraft("");
                setCopyStatus(null);
                editor.current?.focus();
              }}
            >
              {t("draft.clear")}
            </Button>
            <span className="text-sm text-muted-foreground" role="status">
              {copyStatus ? t(`draft.${copyStatus}`) : null}
            </span>
          </div>
        </section>

        <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
          <div className="space-y-2">
            <h2 className="text-sm font-semibold">{t("templates.title")}</h2>
            <div className="flex flex-wrap gap-2">
              {templates.map((id) => (
                <Button
                  key={id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => insert(t(`templates.${id}.text`))}
                >
                  <Plus className="size-3.5" aria-hidden />
                  {t(`templates.${id}.label`)}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-2 border-t pt-4">
            <Label htmlFor="marketplace-reply-search">{t("saved.title")}</Label>
            <Input
              id="marketplace-reply-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("saved.search")}
            />
            <QueryBoundary query={saved}>
              {(items) => {
                const visible = filterQuickMessages(items, search.trim().replace(/^\//, ""));
                if (!visible.length) {
                  return (
                    <p className="text-sm text-muted-foreground">
                      {t(items.length ? "saved.noMatch" : "saved.empty")}
                    </p>
                  );
                }
                return (
                  <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
                    {visible.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          onClick={() => insert(item.message)}
                        >
                          <span className="block truncate text-sm font-medium">
                            /{item.shortcode}
                          </span>
                          <span className="line-clamp-2 break-words text-sm text-muted-foreground">
                            {item.message}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                );
              }}
            </QueryBoundary>
          </div>
        </section>
      </div>
    </div>
  );
}

function CatalogWorkspace({ companyId }: { companyId: string }) {
  const queryClient = useQueryClient();
  const products = useQuery(marketplaceProductsQuery(companyId));
  const listings = useQuery(marketplaceListingsQuery(companyId));
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("0");
  const create = useMutation({
    mutationFn: () =>
      createMarketplaceProduct({
        name: name.trim(),
        price,
        stock: Math.max(Number(stock) || 0, 0),
      }),
    onSuccess: async () => {
      setName("");
      setPrice("");
      setStock("0");
      await queryClient.invalidateQueries({
        queryKey: ["marketplace", "products", companyId],
      });
    },
  });

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <div>
        <h2 className="text-base font-semibold">Catálogo comercial</h2>
        <p className="text-sm text-muted-foreground">
          Produtos e anúncios são isolados por empresa. A publicação Marketplace permanece
          assistida até haver permissão oficial da Meta.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <form
          className="space-y-3 rounded-lg border p-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() && price) create.mutate();
          }}
        >
          <h3 className="text-sm font-semibold">Novo produto</h3>
          <Input
            aria-label="Nome do produto"
            placeholder="Nome do produto"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            aria-label="Preço do produto"
            inputMode="decimal"
            placeholder="Preço"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
          <Input
            aria-label="Estoque do produto"
            inputMode="numeric"
            placeholder="Estoque"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
          />
          <Button type="submit" disabled={create.isPending || !name.trim() || !price}>
            <Plus className="size-4" aria-hidden />
            {create.isPending ? "Salvando…" : "Cadastrar produto"}
          </Button>
          {create.isError && (
            <p className="text-sm text-destructive">
              Não foi possível cadastrar o produto.
            </p>
          )}
        </form>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border p-3">
            <h3 className="mb-2 text-sm font-semibold">
              Produtos ({products.data?.count ?? 0})
            </h3>
            {products.isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando…</p>
            ) : products.isError ? (
              <p className="text-sm text-destructive">Catálogo indisponível.</p>
            ) : products.data?.records.length ? (
              <ul className="space-y-2">
                {products.data.records.slice(0, 8).map((product) => (
                  <li
                    key={product.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="truncate">{product.name}</span>
                    <span className="shrink-0 text-muted-foreground">
                      estoque {product.stock}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                Nenhum produto cadastrado.
              </p>
            )}
          </div>
          <div className="rounded-lg border p-3">
            <h3 className="mb-2 text-sm font-semibold">
              Anúncios ({listings.data?.count ?? 0})
            </h3>
            {listings.isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando…</p>
            ) : listings.isError ? (
              <p className="text-sm text-destructive">Anúncios indisponíveis.</p>
            ) : listings.data?.records.length ? (
              <ul className="space-y-2">
                {listings.data.records.slice(0, 8).map((listing) => (
                  <li
                    key={listing.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="truncate">{listing.title}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {listing.status}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                Nenhum anúncio cadastrado.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
