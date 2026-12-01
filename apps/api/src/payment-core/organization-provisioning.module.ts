import { Global, Module } from '@nestjs/common';
import { OrganizationProvisioner } from '../identity/port/index.js';
import { ProvisionTestGateway } from './application/use-cases/provision-test-gateway.js';
import { PaymentCoreModule } from './payment-core.module.js';

/**
 * Hands Identity what Payment Core sets up for every new Organization (its
 * Test Gateway Connection, ADR 0012). Global so Identity can inject it without
 * importing Payment Core.
 */
@Global()
@Module({
  imports: [PaymentCoreModule],
  providers: [
    { provide: OrganizationProvisioner, useExisting: ProvisionTestGateway },
  ],
  exports: [OrganizationProvisioner],
})
export class OrganizationProvisioningModule {}
