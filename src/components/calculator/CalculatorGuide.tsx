import { t } from '../../lib/i18n';

function Bullet({ children }: { children: string }) {
  return (
    <li className="flex gap-2">
      <span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export function CalculatorGuide() {
  return (
    <section className="mt-4 rounded-[24px] border border-line bg-surface/60 p-5 sm:p-6">
      <h2 className="text-[13px] font-medium text-ink">{t('About the calculator', '关于高级计算')}</h2>
      <p className="mt-2 max-w-[760px] text-[11.5px] leading-relaxed text-muted">
        {t(
          'Edit a formula directly, insert symbols when needed, and calculate exact or high-precision results. Equations are solved automatically, all in your browser.',
          '直接编辑公式、按需插入符号，并得到精确或高精度结果。包含等式的公式会自动求解，全部在浏览器本地完成。',
        )}
      </p>

      <div className="mt-5 grid gap-5 sm:grid-cols-3">
        <div>
          <h3 className="text-[12px] font-medium text-ink">{t('Input', '输入')}</h3>
          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted">
            <Bullet>
              {t(
                'Type or paste a formula, or insert one from the symbol palette.',
                '输入或粘贴公式，也可以使用符号面板插入。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'Press Enter or Ctrl/⌘ + Enter to calculate.',
                '按回车或 Ctrl/⌘ + Enter 计算。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'Formulas containing = are solved for the single unknown.',
                '包含 = 的等式会自动求解唯一未知数。',
              )}
            </Bullet>
          </ul>
        </div>

        <div>
          <h3 className="text-[12px] font-medium text-ink">{t('Results', '结果')}</h3>
          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted">
            <Bullet>
              {t(
                'Exact forms are preferred, followed by a high-precision decimal.',
                '结果优先显示精确形式，并尽可能给出高精度小数。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'Trigonometric equations return principal solutions.',
                '三角方程返回主值解。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'Integrals and derivatives are symbolic where possible.',
                '积分与导数会尽可能进行符号计算。',
              )}
            </Bullet>
          </ul>
        </div>

        <div>
          <h3 className="text-[12px] font-medium text-ink">{t('Angle units', '角度单位')}</h3>
          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted">
            <Bullet>
              {t(
                'Use RAD / DEG in the palette to switch trigonometric angle units.',
                '使用符号面板中的 RAD / DEG 切换三角函数的角度单位。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'The LaTeX source can be edited directly and copied.',
                'LaTeX 源码可以直接编辑与复制。',
              )}
            </Bullet>
          </ul>
        </div>
      </div>

      <p className="mt-4 text-[10px] leading-relaxed text-faint">
        {t(
          'Calculations run locally; nothing is sent to a server.',
          '计算在浏览器本地完成，不会发送到服务器。',
        )}
      </p>
    </section>
  );
}
