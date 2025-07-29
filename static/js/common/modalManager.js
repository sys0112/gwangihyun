window.ModalManager = (function () {
  class Modal {
    constructor(container) {
      this.container = container ? container : document.getElementById("confirmModal");
      if (this.container) {
        this.btModal = bootstrap.Modal.getOrCreateInstance(this.container);
        const closeBtn = this.container.querySelector(".btn-close, .close");
        if (closeBtn) {
          closeBtn.addEventListener("click", () => this.btModal.hide());
        }
      }
    }

    show(title, contents, onConfirm, onCancel) {
      if (!this.container) return;

      this.container.querySelector(".modal-title").innerText = title || "알림";
      this.container.querySelector(".modal-body").innerText = contents;

      const confirmBtn = this.container.querySelector("button.confirm");
      const cancelBtn = this.container.querySelector("button.cancel");

      // 기존 이벤트 제거
      confirmBtn?.replaceWith(confirmBtn.cloneNode(true));
      cancelBtn?.replaceWith(cancelBtn.cloneNode(true));

      // 다시 연결
      const newConfirmBtn = this.container.querySelector("button.confirm");
      const newCancelBtn = this.container.querySelector("button.cancel");

      if (newConfirmBtn && typeof onConfirm === "function") {
        newConfirmBtn.addEventListener("click", () => onConfirm());
      }

      if (newCancelBtn && typeof onCancel === "function") {
        newCancelBtn.addEventListener("click", () => onCancel());
      }

      this.btModal.show();
      if (newConfirmBtn) {
        setTimeout(() => newConfirmBtn.focus(), 800);
      }
    }

    hide() {
      if (!this.container) return;
      this.btModal.hide();
      this.container.querySelector(".modal-body").innerHTML = "";
    }
  }

  return {
    confirmModal: null,
    dangerModal: null,
    warningModal: null,
    alertModal: null,

    init() {
      this.confirmModal = new Modal(document.getElementById("confirmModal"));
      this.dangerModal = new Modal(document.getElementById("dangerModal"));
      this.warningModal = new Modal(document.getElementById("warningModal"));
      this.alertModal = new Modal(document.getElementById("alertModal"));
    },

    openModalPopup(id) {
      $('body').addClass('modal-open');
      typeof id === 'string' ? $('#' + id).modal('show') : $(id).modal('show');
    },

    closeModalPopup(id) {
      typeof id === 'string' ? $('#' + id).modal('hide') : $(id).modal('hide');
    }
  };
})();
