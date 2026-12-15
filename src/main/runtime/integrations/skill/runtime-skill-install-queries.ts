import '../../../../shared/git/admission/git-admission-state'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { detectInstalledAgentsWithShellPathHydration } from '../../../preflight/installed-agent-detection'
import { listManagedSkillInstalls } from '../../../skills/transaction-state/skill-install-provenance'
import { nativeSkillInstallFilesystem } from '../../../skills/filesystem/skill-install-filesystem'
import {
  previewSharedSkillBundleInstall,
  previewSharedSkillInstall
} from '../../../skills/install/skill-install-preview'
import { removeSharedSkillInstall } from '../../../skills/managed-remove/skill-managed-remove-request'
import type { SkillBundleInstallPreviewRequest } from '../../../../shared/skills/installation/skill-bundle-install-contract'
import type {
  SkillInstallPreviewRequest,
  SkillInstallRequest,
  SkillRemoveRequest,
  ManagedSkillInstall
} from '../../../../shared/skills/installation/skill-install-contract'
import type {
  SkillUploadBeginRequest,
  SkillUploadChunkRequest
} from '../../../../shared/skills/sharing/skill-upload-session-contract'
import {
  RuntimeSkillInstallCommands,
  SKILL_SSH_UNAVAILABLE
} from './runtime-skill-install-commands'
import { isSkillSshDestination } from './runtime-skill-install-authority'

export class RuntimeSkillInstallQueries extends RuntimeSkillInstallCommands {
  async previewSharedSkillInstallRequest(request: SkillInstallPreviewRequest) {
    await this.refuseSshDestination(request.destination)
    await this.host.skillTransactionRecovery
    return previewSharedSkillInstall(request, {
      authority: this.authority(),
      stateDirectory: this.userDataPath(),
      detectProviders: detectInstalledAgentsWithShellPathHydration,
      resolveProviderRootOverrides: (destination) => this.roots(destination)
    })
  }
  async previewSharedSkillBundleInstallRequest(request: SkillBundleInstallPreviewRequest) {
    await this.refuseSshDestination(request.destination)
    await this.host.skillTransactionRecovery
    return previewSharedSkillBundleInstall(request, {
      authority: this.authority(),
      stateDirectory: this.userDataPath(),
      detectProviders: detectInstalledAgentsWithShellPathHydration,
      resolveProviderRootOverrides: (destination) => this.roots(destination)
    })
  }
  async removeSharedSkillInstallRequest(request: SkillRemoveRequest) {
    await this.refuseSshDestination(request.destination)
    await this.host.skillTransactionRecovery
    return removeSharedSkillInstall(request, {
      authority: this.authority(),
      stateDirectory: this.userDataPath(),
      detectProviders: detectInstalledAgentsWithShellPathHydration,
      resolveProviderRootOverrides: (destination) => this.roots(destination)
    })
  }
  async listManagedSkillInstalls(connectionId?: string): Promise<ManagedSkillInstall[]> {
    if (connectionId) {
      throw new Error(SKILL_SSH_UNAVAILABLE)
    }
    await this.host.skillTransactionRecovery
    const runtimeId = this.host.getRuntimeId()
    // Overlap independent receipt walk and workspace resolution; fleet resolution may require an SSH scan round trip.
    const [installs, worktrees] = await Promise.all([
      listManagedSkillInstalls(join(this.userDataPath(), 'skill-installs'), {
        observeReceipt: async (receipt) =>
          nativeSkillInstallFilesystem.observeSkill(receipt.canonicalPath, receipt.fileModes)
      }),
      this.host.listResolvedWorktrees()
    ])
    const folders = this.host.listFolderWorkspaces()
    return installs.flatMap((install): ManagedSkillInstall[] => {
      if (install.scope === 'global') {
        // Legacy receipts installed into a WSL distro keep their `…:wsl:<distro>` identity on disk;
        // their files read like any other UNC folder now, so they list as plain global installs.
        return [
          {
            ...install,
            destination: { scope: 'global' as const }
          }
        ]
      }
      const worktree = worktrees.find(
        (candidate) => install.destinationIdentity === `workspace:${runtimeId}:${candidate.id}`
      )
      const folder = folders.find(
        (candidate) => install.destinationIdentity === `workspace:${runtimeId}:${candidate.id}`
      )
      return worktree
        ? [{ ...install, destination: { scope: 'workspace' as const, worktreeId: worktree.id } }]
        : folder
          ? [
              {
                ...install,
                destination: { scope: 'workspace' as const, folderWorkspaceId: folder.id }
              }
            ]
          : []
    })
  }
  async skillInstallDestinationUsesSsh(destination: SkillInstallRequest['destination']) {
    return isSkillSshDestination(this.host, destination)
  }
  async resolveSkillDiscoveryProviderRoots(_target: { kind: 'native-host' }) {
    return this.roots({
      scope: 'global',
      homeDirectory: homedir()
    })
  }
  beginSkillUpload(request: SkillUploadBeginRequest) {
    return this.requireUploads().begin(request)
  }
  appendSkillUploadChunk(request: SkillUploadChunkRequest) {
    return this.requireUploads().append(request)
  }
  commitSkillUpload(uploadId: string) {
    return this.requireUploads().commit(uploadId)
  }
  cancelSkillUpload(uploadId: string) {
    return this.requireUploads().cancel(uploadId)
  }
}
