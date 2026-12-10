import { Head, router, useForm } from '@inertiajs/react';
import { Check, Copy, KeyRound, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface BetaCodeRow {
    id: number;
    code: string;
    link: string;
    note: string | null;
    days: number;
    credits: number;
    max_uses: number | null;
    uses: number;
    expires_at: string | null;
    disabled: boolean;
    usable: boolean;
    redeemed_by: string[];
    created_at: string;
}

/**
 * Internal tool: create beta tester codes and see who redeemed them. A code
 * unlocks the app for N days and adds image credits (BetaCodeRedeemer).
 */
export default function BetaCodes({ codes }: { codes: BetaCodeRow[] }) {
    const form = useForm({
        count: '5',
        code: '',
        note: '',
        days: '30',
        credits: '50',
        max_uses: '1',
        expires_at: '',
    });
    const [copied, setCopied] = useState<string | null>(null);

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        form.transform((data) => ({
            ...data,
            count: Number(data.count) || 1,
            code: data.code.trim() || null,
            note: data.note.trim() || null,
            days: Number(data.days),
            credits: Number(data.credits),
            max_uses: data.max_uses.trim() ? Number(data.max_uses) : null,
            expires_at: data.expires_at || null,
        }));
        form.post('/beta-codes', {
            preserveScroll: true,
            onSuccess: () => form.reset('code', 'note'),
        });
    };

    const copy = async (key: string, text: string) => {
        await navigator.clipboard.writeText(text);
        setCopied(key);
        window.setTimeout(() => setCopied(null), 1500);
    };

    const usableCodes = codes.filter((c) => c.usable);
    const copyAll = () =>
        copy(
            '__all__',
            usableCodes.map((c) => `${c.code}  ${c.link}`).join('\n'),
        );

    const customCode = form.data.code.trim() !== '';

    return (
        <>
            <Head title="Códigos beta" />

            <div className="mx-auto w-full max-w-5xl px-6 py-8">
                <div className="mb-6 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100">
                        <KeyRound className="h-5 w-5 text-gray-700" />
                    </div>
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900">
                            Códigos beta
                        </h1>
                        <p className="text-sm text-gray-500">
                            Cada código libera o Slidezz por X dias e soma
                            créditos de imagem. Mande o link: quem não tem conta
                            cai no cadastro e o código entra sozinho.
                        </p>
                    </div>
                </div>

                <form
                    onSubmit={submit}
                    className="mb-10 grid gap-4 rounded-2xl border border-gray-200 bg-white p-5 sm:grid-cols-3"
                >
                    <div className="space-y-1.5">
                        <Label htmlFor="count">Quantos códigos</Label>
                        <Input
                            id="count"
                            type="number"
                            min={1}
                            max={200}
                            value={customCode ? '1' : form.data.count}
                            disabled={customCode}
                            onChange={(e) =>
                                form.setData('count', e.target.value)
                            }
                        />
                        {form.errors.count && (
                            <p className="text-xs text-red-600">
                                {form.errors.count}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="days">Dias de acesso</Label>
                        <Input
                            id="days"
                            type="number"
                            min={1}
                            value={form.data.days}
                            onChange={(e) =>
                                form.setData('days', e.target.value)
                            }
                        />
                        {form.errors.days && (
                            <p className="text-xs text-red-600">
                                {form.errors.days}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="credits">Créditos de imagem</Label>
                        <Input
                            id="credits"
                            type="number"
                            min={0}
                            value={form.data.credits}
                            onChange={(e) =>
                                form.setData('credits', e.target.value)
                            }
                        />
                        {form.errors.credits && (
                            <p className="text-xs text-red-600">
                                {form.errors.credits}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="max_uses">
                            Usos por código (vazio = sem limite)
                        </Label>
                        <Input
                            id="max_uses"
                            type="number"
                            min={1}
                            value={form.data.max_uses}
                            onChange={(e) =>
                                form.setData('max_uses', e.target.value)
                            }
                        />
                        {form.errors.max_uses && (
                            <p className="text-xs text-red-600">
                                {form.errors.max_uses}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="code">Código próprio (opcional)</Label>
                        <Input
                            id="code"
                            placeholder="ex.: LANCAMENTO"
                            value={form.data.code}
                            onChange={(e) =>
                                form.setData(
                                    'code',
                                    e.target.value.toUpperCase(),
                                )
                            }
                        />
                        {form.errors.code && (
                            <p className="text-xs text-red-600">
                                {form.errors.code}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="expires_at">Vale até (opcional)</Label>
                        <Input
                            id="expires_at"
                            type="date"
                            value={form.data.expires_at}
                            onChange={(e) =>
                                form.setData('expires_at', e.target.value)
                            }
                        />
                        {form.errors.expires_at && (
                            <p className="text-xs text-red-600">
                                {form.errors.expires_at}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="note">Pra quem (nota)</Label>
                        <Input
                            id="note"
                            placeholder="ex.: grupo de social media do WhatsApp"
                            value={form.data.note}
                            onChange={(e) =>
                                form.setData('note', e.target.value)
                            }
                        />
                    </div>
                    <div className="flex items-end">
                        <Button
                            type="submit"
                            disabled={form.processing}
                            className="w-full rounded-full bg-[#1A2023] text-white hover:bg-[#2A3438]"
                        >
                            {form.processing && (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            )}
                            Gerar
                        </Button>
                    </div>
                </form>

                <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-medium text-gray-900">
                        {codes.length} códigos · {usableCodes.length} ativos
                    </h2>
                    {usableCodes.length > 0 && (
                        <button
                            type="button"
                            onClick={copyAll}
                            className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-gray-900"
                        >
                            {copied === '__all__' ? (
                                <Check className="h-3.5 w-3.5" />
                            ) : (
                                <Copy className="h-3.5 w-3.5" />
                            )}
                            Copiar todos os ativos
                        </button>
                    )}
                </div>

                {codes.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-gray-200 py-12 text-center text-sm text-gray-400">
                        Nenhum código ainda.
                    </p>
                ) : (
                    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-gray-100 text-xs text-gray-500">
                                <tr>
                                    <th className="px-4 py-2.5 font-medium">
                                        Código
                                    </th>
                                    <th className="px-4 py-2.5 font-medium">
                                        Nota
                                    </th>
                                    <th className="px-4 py-2.5 font-medium">
                                        Dá
                                    </th>
                                    <th className="px-4 py-2.5 font-medium">
                                        Usos
                                    </th>
                                    <th className="px-4 py-2.5 font-medium">
                                        Quem usou
                                    </th>
                                    <th className="px-4 py-2.5 font-medium" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {codes.map((c) => (
                                    <tr
                                        key={c.id}
                                        className={
                                            c.usable ? '' : 'text-gray-400'
                                        }
                                    >
                                        <td className="px-4 py-2.5">
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono font-medium">
                                                    {c.code}
                                                </span>
                                                <button
                                                    type="button"
                                                    title="Copiar código"
                                                    onClick={() =>
                                                        copy(`c${c.id}`, c.code)
                                                    }
                                                    className="text-gray-400 hover:text-gray-900"
                                                >
                                                    {copied === `c${c.id}` ? (
                                                        <Check className="h-3.5 w-3.5" />
                                                    ) : (
                                                        <Copy className="h-3.5 w-3.5" />
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        copy(`l${c.id}`, c.link)
                                                    }
                                                    className="text-xs text-gray-500 underline-offset-2 hover:text-gray-900 hover:underline"
                                                >
                                                    {copied === `l${c.id}`
                                                        ? 'copiado'
                                                        : 'link'}
                                                </button>
                                            </div>
                                            {(c.expires_at || !c.usable) && (
                                                <p className="mt-0.5 text-xs text-gray-400">
                                                    {c.disabled
                                                        ? 'desativado'
                                                        : !c.usable
                                                          ? 'esgotado ou vencido'
                                                          : `vale até ${c.expires_at}`}
                                                </p>
                                            )}
                                        </td>
                                        <td className="max-w-48 truncate px-4 py-2.5">
                                            {c.note ?? '-'}
                                        </td>
                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                            {c.days} dias · {c.credits} créd.
                                        </td>
                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                            {c.uses}/{c.max_uses ?? '∞'}
                                        </td>
                                        <td className="max-w-64 px-4 py-2.5 text-xs">
                                            {c.redeemed_by.length > 0
                                                ? c.redeemed_by.join(', ')
                                                : '-'}
                                        </td>
                                        <td className="px-4 py-2.5 text-right">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.patch(
                                                        `/beta-codes/${c.id}/toggle`,
                                                        {},
                                                        {
                                                            preserveScroll: true,
                                                        },
                                                    )
                                                }
                                                className="text-xs text-gray-500 hover:text-gray-900"
                                            >
                                                {c.disabled
                                                    ? 'Reativar'
                                                    : 'Desativar'}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </>
    );
}
