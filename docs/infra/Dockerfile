ARG MOQUI_IMAGE=zetaerp-moqui:clean-staging
FROM ${MOQUI_IMAGE}
USER root
# A fresh HMS runtime, with no ERP components, customer records or signing keys.
RUN rm -rf /opt/moqui/runtime/component/* /opt/moqui/runtime/db/* /opt/moqui/runtime/log/* /opt/moqui/runtime/sessions/* /opt/moqui/runtime/txlog/* /opt/moqui/runtime/script-classes/* \
    && rm -f /opt/moqui/WEB-INF/classes/qz-private-key.pem \
    && mkdir -p /opt/moqui/runtime/log /opt/moqui/runtime/txlog /opt/moqui/runtime/sessions \
    && chown -R 10001:10001 /opt/moqui
COPY --chown=10001:10001 component/ /opt/moqui/runtime/component/
COPY --chown=10001:10001 docs/infra/MoquiConf.xml /opt/moqui/runtime/conf/IdeaConf.xml
WORKDIR /opt/moqui
USER 10001:10001
CMD ["java", "-cp", ".", "MoquiStart", "conf=conf/IdeaConf.xml"]
