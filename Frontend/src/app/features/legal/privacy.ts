import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/ui/icon';

/**
 * Política de tratamiento de datos personales (Ley 1581 de 2012 y Decreto
 * 1377 de 2013). Texto base: cada empresa debe revisarlo con su asesor legal
 * y completar sus datos de contacto. La versión debe coincidir con
 * PRIVACY_POLICY_VERSION del backend.
 */
@Component({
  selector: 'hr-privacy',
  imports: [RouterLink, Icon],
  template: `
    <main class="legal">
      <a class="back" routerLink="/"><hr-icon name="arrow-left" [size]="16" /> HRevolution</a>
      <article>
        <p class="eyebrow">Versión {{ version }} · vigente desde diciembre de 2026</p>
        <h1>Política de tratamiento de datos personales</h1>
        <p>
          HRevolution es una plataforma de gestión de personas. Esta política explica qué datos tratamos, para qué, y
          cómo puedes ejercer tus derechos como titular, conforme a la Ley 1581 de 2012 y el Decreto 1377 de 2013 de
          Colombia.
        </p>

        <h2>1. Quién es responsable</h2>
        <p>
          Cada empresa que usa HRevolution es <b>responsable</b> de los datos de su equipo: decide qué información registra
          y con qué fin. HRevolution actúa como <b>encargado</b>: guarda y procesa la información por cuenta de esa empresa
          y solo para prestar el servicio. Para tu cuenta de acceso (nombre, correo y contraseña), HRevolution es
          responsable.
        </p>

        <h2>2. Qué datos tratamos</h2>
        <ul>
          <li><b>De identificación y contacto:</b> nombres, apellidos, correo, celular, foto y redes que decidas compartir.</li>
          <li><b>Laborales:</b> cargo, área, líder, fecha de ingreso, ubicación, historial laboral, habilidades, metas y formación.</li>
          <li><b>Ausencias:</b> fechas, tipo y motivo. El motivo de una incapacidad puede ser un <b>dato sensible</b> de salud.</li>
          <li><b>De uso:</b> reconocimientos, reacciones, lecturas de documentos y la ficha de la oficina virtual.</li>
        </ul>

        <h2>3. Para qué los usamos</h2>
        <ul>
          <li>Administrar el directorio, las ausencias, el desempeño, la formación y la comunicación interna de tu empresa.</li>
          <li>Enviarte correos del servicio: invitaciones y enlaces para restablecer tu contraseña.</li>
          <li>Mantener la seguridad de la plataforma y cumplir obligaciones legales.</li>
        </ul>
        <p>No vendemos tus datos ni los usamos para publicidad.</p>

        <h2>4. Datos sensibles</h2>
        <p>
          No estás obligado a entregar datos sensibles. Si registras el motivo de una incapacidad, solo lo ven tú, tu líder
          directo y los administradores de tu empresa; el resto del equipo solo ve las fechas.
        </p>

        <h2>5. Tus derechos</h2>
        <p>Como titular puedes:</p>
        <ul>
          <li><b>Conocer y acceder</b> a tus datos: en <i>Configuración → Tu cuenta → Descargar mis datos</i>.</li>
          <li><b>Actualizarlos y rectificarlos:</b> desde <i>Mi perfil</i>, o pidiéndoselo a un administrador de tu empresa.</li>
          <li><b>Revocar la autorización y pedir la supresión:</b> en <i>Configuración → Tu cuenta → Borrar mi cuenta</i>. Los
            datos del directorio de tu empresa los suprime un administrador de esa empresa.</li>
          <li><b>Presentar quejas</b> ante la Superintendencia de Industria y Comercio (SIC).</li>
        </ul>
        <p>Las consultas se responden en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles.</p>

        <h2>6. Seguridad y conservación</h2>
        <p>
          La información viaja cifrada (HTTPS), las contraseñas se guardan con hash y cada persona ve solo lo que su rol
          permite. Conservamos los datos mientras la cuenta o la relación con la empresa estén vigentes y durante los
          plazos que exija la ley.
        </p>

        <h2>7. Contacto</h2>
        <p>
          Para ejercer tus derechos, escribe primero al administrador de tu empresa. Si no obtienes respuesta, contacta al
          equipo de HRevolution por los canales del repositorio del proyecto.
        </p>
        <p class="muted">Si esta política cambia, te pediremos aceptar la nueva versión.</p>
      </article>
    </main>
  `,
  styles: `
    .legal {
      max-width: 760px;
      margin: 0 auto;
      padding: 32px 22px 80px;
      line-height: 1.65;
    }
    .back {
      display: inline-flex;
      gap: 6px;
      align-items: center;
      font-weight: 700;
      color: var(--brand);
    }
    .eyebrow {
      margin: 28px 0 4px;
      font-size: 13px;
      font-weight: 700;
      color: var(--brand);
    }
    h1 {
      margin: 0 0 12px;
      font-family: var(--font-display);
      font-size: clamp(28px, 5vw, 38px);
      line-height: 1.15;
    }
    h2 {
      margin: 28px 0 6px;
      font-size: 19px;
    }
    ul {
      padding-left: 20px;
    }
    li {
      margin: 4px 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Privacy {
  protected readonly version = '2026-12';
}
